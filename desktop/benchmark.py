r"""Opt-in Windows QA only. Run with project Python against a fresh --test install
on D: (requires psutil, websockets and NVIDIA-SMI). No image capture.
Usage: python desktop/benchmark.py D:\qa\app suite  (or keyboard, repeat, pair, soak, smoke)
The QA-only probes run in memory after the initial unmodified launch.

Frame timings measure successive calls to renderer.render, not display presents.
CPU is normalized across all logical processors. Private bytes exclude shared
pages, unlike the sum of working sets. GPU process counters are spot samples.
The nv* fields cover the entire NVIDIA adapter, even when ANGLE uses the iGPU.
Camera age and delivery use same-machine wall timestamps from the game.
No timestamps from the camera hardware or the physical display are available.
"""
import base64
import json
import math
import os
from pathlib import Path
import re
import socket
from statistics import mean, median
import subprocess
import sys
from time import monotonic, sleep
from urllib.request import urlopen

import psutil
from websockets.sync.client import connect


def distribution(values):
    """Intervals in ms. Lows use reciprocal mean of the slowest ceil(N*p) frames."""
    if not values:
        return {}
    v = sorted(values)
    n = len(v)
    return dict(frames=n, fps=1000/mean(v), medianFps=1000/median(v),
                low1=1000/mean(v[-math.ceil(n*.01):]),
                low01=1000/mean(v[-math.ceil(n*.001):]),
                avg=mean(v), median=median(v), p95=v[math.ceil(.95*n)-1],
                p99=v[math.ceil(.99*n)-1], worst=v[-1], long33=sum(t > 1000/30 for t in v))


def instrument(source):
    # Bind to the existing presentation call only. Fail closed on bundle changes.
    pattern = r'(window\.sixaroRenderLimit.{1,170}?)([\w$]+)(\.render\([\w$]+,[\w$]+\))'
    source, count = re.subn(pattern, r'\1(window.qaFrame(\2),\2\3)', source)
    if count != 1:
        raise ValueError('Expected a single render call behind the desktop limiter')
    key = 'new WebSocket(' + chr(96) + 'ws://127.0.0.1:8765/game' + chr(96) + ')'
    if source.count(key) != 1:
        raise ValueError('Could not identify the game camera socket')
    return source.replace(key, '(window.qaSocket=' + key + ')')


PROBE = """
// Ignore physical pointer clicks only inside this automated QA page.
// Keep programmatic clicks, Space activation and the native close control.
addEventListener('click',e=>{
 if(e.isTrusted && e.detail>0){e.preventDefault();e.stopImmediatePropagation()}
},true)
window.qaReset=()=>{
 window.qa={frames:[],cam:[],input:[],mutations:0,draw:0,tris:0,resources:null}
 window.qaLast=0
}
qaReset()
const send=WebSocket.prototype.send
WebSocket.prototype.send=function(command){
 if(this===window.qaSocket && window.qaKeyboard && (command==='tracking:on'||command==='preview:on'))return
 return send.call(this,command)
}
new MutationObserver(list=>qa.mutations+=list.length)
 .observe(document.body,{subtree:true,childList:true,attributes:true})
window.qaFrame=r=>{
 const now=performance.now(),info=r.info
 if(qaLast && qa.frames.length<60000){
   qa.frames.push(now-qaLast)
   qa.draw+=info.render.calls
   qa.tris+=info.render.triangles
 }
 if(window.qaInput && qa.input.length<1000){qa.input.push(now-window.qaInput);window.qaInput=0}
 window.qaLast=now
 window.qaInfo=info
}
addEventListener('keydown',e=>{if(e.code==='Space')window.qaInput=performance.now()},true)
window.qaSocket.addEventListener('message',e=>{
 if(typeof e.data!=='string'||qa.cam.length>=12000)return
 const d=JSON.parse(e.data)
 if(d.frame_seq)qa.cam.push([d.frame_seq,d.read_ms,d.inference_ms,d.detection_ms,
   d.tracking_ms,d.recognition_cpu_ms,d.processing_ms,Date.now()-d.sent_ms,Date.now()-d.capture_ms])
})
"""


class Page:
    def __init__(self, ws):
        self.ws = ws
        self.seq = 0

    def call(self, method, **params):
        self.seq += 1
        self.ws.send(json.dumps(dict(id=self.seq, method=method, params=params)))
        while True:
            event = json.loads(self.ws.recv(timeout=12))
            if event.get('id') == self.seq:
                return event['result']

    def js(self, expr):
        result = self.call('Runtime.evaluate', expression=expr, returnByValue=True)
        if 'exceptionDetails' in result:
            raise RuntimeError(result['exceptionDetails']['text'], expr[:100])
        return result['result'].get('value')

    def load(self, app):
        path, = (app/'web/assets').glob('main-*.js')
        code = instrument(path.read_text(encoding='utf8'))
        self.call('Fetch.enable', patterns=[dict(urlPattern='http://127.0.0.1:5173/assets/'+path.name)])
        self.call('Page.reload')
        while True:
            event = json.loads(self.ws.recv(timeout=12))
            if event.get('method') == 'Fetch.requestPaused':
                self.call('Fetch.fulfillRequest', requestId=event['params']['requestId'],
                          responseCode=200, responseHeaders=[dict(name='Content-Type', value='text/javascript')],
                          body=base64.b64encode(code.encode()).decode())
                self.call('Fetch.disable')
                break
        self.wait('MAIN_MENU')
        self.js(PROBE)

    def wait(self, screen):
        for _ in range(100):
            if self.js('document.body.dataset.screen') == screen:
                return
            sleep(.15)
        raise RuntimeError(screen, self.js('document.body.dataset.screen'))

    def click(self, *names):
        for name in names:
            selector = f'[data-action="{name}"]'
            self.js(f"document.querySelector('{selector}').click()")
            sleep(.35)

    def key(self, code):
        for kind in ('keyDown', 'keyUp'):
            self.call('Input.dispatchKeyEvent', type=kind, key=' ' if code == 32 else 'Escape',
                      code='Space' if code == 32 else 'Escape', windowsVirtualKeyCode=code)

    def practice(self):
        if self.js('document.body.dataset.screen') == 'MAIN_MENU':
            self.click('PRACTICE_SETUP')
        self.click('drill0', 'train')
        self.wait('GAMEPLAY')
        self.focus_swing()

    def focus_swing(self):
        self.js("[...document.querySelectorAll('button')].find(b=>b.innerText.toUpperCase().includes('TEST SWING')).focus()")

    def pause(self):
        self.key(27)
        self.wait('PAUSED')


def hardware():
    # The vendor values are adapter-wide. They may describe an idle secondary GPU.
    raw = subprocess.check_output(['nvidia-smi', '--query-gpu=utilization.gpu,memory.used,temperature.gpu,power.draw,clocks.gr,clocks_event_reasons.hw_thermal_slowdown',
                                   '--format=csv,noheader,nounits'], text=True, timeout=6,
                                  creationflags=subprocess.CREATE_NO_WINDOW)
    fields = raw.strip().split(', ')
    if float(fields[2]) >= 85 or fields[5] == 'Active' or not psutil.sensors_battery().power_plugged:
        raise RuntimeError('Stopping on heat, throttling or power change')
    return dict(zip(['nvUtil','nvMem','nvTemp','nvPower','nvClock'], map(float,fields[:5])))


def sample(proc):
    row = dict(system=psutil.cpu_percent(), threads=0, rss=0, private=0)
    for child in [proc]+proc.children(recursive=True):
        try:
            with child.oneshot():
                name = child.name().lower().split('.')[0]
                if name == 'msedgewebview2':
                    name = 'web'
                times = child.cpu_times()
                mem = child.memory_info()
                row['threads'] += child.num_threads()
                row['rss'] += mem.rss/2**20
                row['private'] += mem.private/2**20
                row[name+'Ram'] = row.get(name+'Ram',0) + mem.private/2**20
                row[child.pid] = (name, times.user+times.system)
        except psutil.NoSuchProcess:
            continue
    return row


def gpu_sample(pids):
    # Two samples, scoped to the WebView2 process tree and Windows 3D engines.
    script = r"""
    $samples=(Get-Counter '\GPU Process Memory(*)\Dedicated Usage','\GPU Process Memory(*)\Shared Usage','\GPU Engine(*)\Utilization Percentage' -MaxSamples 2 -ErrorAction SilentlyContinue)[-1].CounterSamples |
      Where-Object { $_.InstanceName -match '^pid_(PIDS)_' }
    foreach($key in 'dedicated usage','shared usage','engtype_3D'){
      ($samples | Where-Object Path -Like "*$key*" | Measure-Object CookedValue -Sum).Sum
    }"""
    return subprocess.Popen(['powershell.exe','-NoProfile','-Command',script.replace('PIDS','|'.join(map(str,pids)))],
                            stdout=subprocess.PIPE, text=True, creationflags=subprocess.CREATE_NO_WINDOW)


def measure(page, proc, name, seconds, swing=False):
    print('start',name,flush=True)
    page.js('qaReset()')
    start = last = monotonic()
    prev = sample(proc)
    rows = []
    counters = gpu_sample([k for k in prev if isinstance(k,int)])
    while monotonic()-start < seconds:
        sleep(min(2,max(0,seconds-(monotonic()-start))))
        screen = page.js('document.body.dataset.screen')
        if swing and screen=='GAMEPLAY':
            page.focus_swing()
            page.key(32)
        now = monotonic()
        cur = sample(proc)
        row = {k:v for k,v in cur.items() if isinstance(k,str)}
        row['tree'] = 0
        for pid in cur.keys() & prev.keys():
            if isinstance(pid,int):
                key, total = cur[pid]
                cpu = (total-prev[pid][1])*100/((now-last)*psutil.cpu_count())
                row[key] = row.get(key,0)+cpu
                row['tree'] += cpu
        prev, last = cur, now
        if len(rows)%3 == 0:
            row.update(hardware())
        rows.append(row)
        if screen == 'MATCH_RESULT' and name=='competitive':
            break
        if name.startswith('soak') and screen!='GAMEPLAY':
            break
    duration = monotonic()-start
    q = page.js('({...qa,screen:document.body.dataset.screen,heap:performance.memory?.usedJSHeapSize/1048576,resources:window.qaInfo&&{...qaInfo.memory,programs:qaInfo.programs.length}})')
    stats = {k:mean(x[k] for x in rows if k in x) for k in set().union(*rows)}
    gpu = counters.communicate(timeout=12)[0].strip().splitlines()
    if len(gpu)==3:
        stats.update(dedicated=float(gpu[0])/2**20,shared=float(gpu[1])/2**20,engine3D=float(gpu[2]))
    stats.update(duration=duration, samples=len(rows), peak=max(x['private'] for x in rows),
                 first=rows[0]['private'], last=rows[-1]['private'], heap=q['heap'],
                 maxTemp=max(x.get('nvTemp',-1) for x in rows), mutations=q['mutations']/duration)
    if q['frames']:
        stats.update(distribution(q['frames']), draw=q['draw']/len(q['frames']), triangles=q['tris']/len(q['frames']))
    if q['input']:
        stats.update(keyRender=median(q['input']))
    if q['cam']:
        cam=q['cam']
        stats.update(camFps=len(cam)/duration, gaps=cam[-1][0]-cam[0][0]+1-len(cam))
        stats['stale300']=sum(abs(frame[8])>300 for frame in cam)
        for i,k in enumerate(['read','infer','detect','track','classify','process','delivery','age'],1):
            stats[k]=mean(frame[i] for frame in cam)
    record={'name':name,'screen':q['screen'],'resources':q.get('resources'),
            **{key:round(value,3) for key,value in stats.items()}}
    print(json.dumps(record),flush=True)
    return q['screen']


def run(app,page,proc,mode):
    page.load(app)
    print(page.js("""(()=>{let gl=document.querySelector('canvas').getContext('webgl2')
      return [gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      innerWidth,innerHeight,devicePixelRatio,window.sixaroRenderLimit]})()"""),flush=True)
    sleep(5)
    def bench(name,duration,swing=False):
        return measure(page,proc,name,duration,swing)
    if mode=='smoke':
        for screen in ('CAREER','TOURNAMENT','MATCH_HISTORY','TEAM_SELECTION'):
            page.click(screen)
            page.wait(screen)
            page.click('back')
            page.wait('MAIN_MENU')
            print(screen,'OK')
        page.click('SETTINGS','tabAudio')
        state="document.querySelector('#musicEnabled').checked"
        initial=page.js(state)
        page.js("document.querySelector('#musicEnabled').click()")
        page.click('full')
        if 'Exit' not in page.js("document.querySelector('[data-action=full]').innerText"):
            raise RuntimeError('Fullscreen')
        page.click('full')
        if 'Exit' in page.js("document.querySelector('[data-action=full]').innerText"):
            raise RuntimeError('Windowed')
        page.call('Page.reload')
        sleep(3)
        page.wait('MAIN_MENU')
        page.click('SETTINGS','tabAudio')
        if page.js(state)==initial:
            raise RuntimeError('Setting lost on reload')
        print('Fullscreen/windowed/audio persistence OK')
        return
    if mode=='soak':
        page.practice()
        completed=0
        for i in range(40):
            screen=bench('soak'+str(i),60,True)
            if screen=='GAMEPLAY':
                if not page.js("qa.cam.length && qa.frames.length && qaSocket.readyState===1"):
                    raise RuntimeError('Missing camera or rendering activity')
                completed+=1
                if completed==30:
                    return
            elif screen in ('MAIN_MENU','MATCH_RESULT'):
                print('Discarding menu transition',i,flush=True)
                if screen=='MATCH_RESULT':
                    page.click('MAIN_MENU')
                page.practice()
            elif screen=='PAUSED':
                print('Discarding paused window',i,flush=True)
                for _ in range(60):
                    if not page.js('document.hidden'):
                        break
                    sleep(1)
                else:
                    raise RuntimeError('QA window remains hidden')
                page.click('resume')
                page.wait('GAMEPLAY')
                page.focus_swing()
            else:
                raise RuntimeError('Practice interrupted')
        raise RuntimeError('Too many interrupted windows')
    if mode in ('repeat','pair'):
        page.practice()
        for i in range(3 if mode=='repeat' else 1):
            page.js("window.qaKeyboard=true;qaSocket.send('tracking:off');qaSocket.send('preview:off')")
            sleep(5)
            if bench('keyboard'+str(i),30,True)!='GAMEPLAY' or page.js('qa.cam.length'):
                raise RuntimeError('Keyboard workload interrupted')
            page.js("window.qaKeyboard=false;qaSocket.send('tracking:on');qaSocket.send('preview:on')")
            sleep(5)
            if bench('camera'+str(i),30,True)!='GAMEPLAY' or not page.js('qa.cam.length'):
                raise RuntimeError('Camera workload interrupted')
        return
    if mode=='suite' and bench('menu',60)!='MAIN_MENU':
        raise RuntimeError('Idle workload interrupted')
    t=monotonic()
    page.practice()
    print('practice ready',monotonic()-t,flush=True)
    page.js("window.qaKeyboard=true;qaSocket.send('tracking:off');qaSocket.send('preview:off')")
    sleep(3)
    bench('keyboard',120,True)
    if page.js('qa.cam.length'):
        print('EXCLUDE keyboard run: received camera messages',flush=True)
    if mode=='keyboard':
        return
    page.js("window.qaKeyboard=false;qaSocket.send('tracking:on');qaSocket.send('preview:on')")
    sleep(3)
    bench('camera',120,True)
    page.pause()
    bench('pause',60)
    page.click('resume')
    page.wait('GAMEPLAY')
    sleep(2)
    page.pause()
    page.click('endTraining')
    page.wait('MATCH_RESULT')
    bench('result',60)
    page.click('MAIN_MENU')
    for i in range(5):
        page.practice()
        sleep(4)
        page.pause()
        page.click('endTraining','MAIN_MENU')
        page.wait('MAIN_MENU')
        bench('cycle'+str(i),6)
    page.click('TEAM_SELECTION','confirmTeams')
    page.js("document.querySelector('#format').value='1'")
    page.click('chase')
    page.wait('GAMEPLAY')
    bench('competitive',180,True)


def launch(app, mode):
    if app.drive.upper()!='D:' or (app/'SIXARO-QA-TEST').read_text()!='isolated profile':
        raise RuntimeError('Requires isolated D: installation')
    if any((p.info['name'] or '').casefold()=='sixaro.exe' for p in psutil.process_iter(['name'])):
        raise RuntimeError('Game already running')
    if mode not in {'suite','keyboard','repeat','pair','soak','smoke'}:
        raise ValueError(mode)
    hardware()
    for port in (5173,8765,8770):
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',port))
    env=dict(os.environ,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=0',
             TEMP=str(app.parent),TMP=str(app.parent))
    start=monotonic()
    game=subprocess.Popen([app/'SIXARO.exe'],cwd=app,env=env)
    proc=psutil.Process(game.pid)
    times={}
    try:
        while monotonic()-start<55:
            sleep(.15)
            try:
                for port in (5173,8770,8765):
                    if port not in times:
                        with socket.create_connection(('127.0.0.1',port),timeout=.2):
                            times[port]=monotonic()-start
                debug=next((app/'qa-profile').rglob('DevToolsActivePort')).read_text().splitlines()[0]
                with urlopen('http://127.0.0.1:'+debug+'/json',timeout=2) as response:
                    target=next(p for p in json.load(response) if p['url']=='http://127.0.0.1:5173/')
                break
            except (OSError,StopIteration,IndexError):
                continue
        else:
            raise TimeoutError(times)
        times['page']=monotonic()-start
        url=target['webSocketDebuggerUrl']
        if not url.startswith('ws://127.0.0.1:'+debug+'/'):
            raise RuntimeError('Expected a local QA debugging endpoint')
        with connect(url,proxy=None,max_size=16*2**20) as ws:
            page=Page(ws)
            page.wait('MAIN_MENU')
            times['menu']=monotonic()-start
            print(times,flush=True)
            run(app,page,proc,mode)
    finally:
        if game.poll() is None:
            subprocess.run(['powershell.exe','-NoProfile','-Command',f'(Get-Process -Id {game.pid}).CloseMainWindow()'])
            print('exit',game.wait(timeout=20),flush=True)


if __name__=='__main__':
    app=Path(sys.argv[1]).resolve()
    launch(app,sys.argv[2])
