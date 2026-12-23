"""Build from the project venv on Windows x64."""
import hashlib, os, subprocess, sys, urllib.request, zipfile
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
os.chdir(root)
cache = Path('desktop/cache')
cache.mkdir(exist_ok=True)
lib = Path('venv/Lib/site-packages')
def fetch(name,url,expected):
    p=cache/(name+'.zip')
    if not p.exists():
        urllib.request.urlretrieve(url,p)
    if hashlib.sha256(p.read_bytes()).hexdigest()!=expected:
        raise ValueError('Unexpected archive '+name)
    return zipfile.ZipFile(p)

sdk=fetch('sdk','https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3537.50/microsoft.web.webview2.1.0.3537.50.nupkg','5ea526bbd728adda0da4d31219267e96460494a427e4894c4e09d9f320f4b9aa')
python=fetch('python','https://www.python.org/ftp/python/3.13.9/python-3.13.9-embed-amd64.zip','91d828c2da3a029b41699e918674a0cb379c02cf20dab9c501306885f837402a')
dlls=['Microsoft.Web.WebView2.'+x+'.dll' for x in ('Core','WinForms')]
for name in dlls:
    (cache/name).write_bytes(sdk.read('lib/net462/'+name))
# Rasterize the original sixaro.svg polygon for Win32 icons.
icon=Image.new('RGBA',(320,320),'#050914')
draw=ImageDraw.Draw(icon)
draw.polygon([4*i for i in (25,6,78,6,64,22,29,22,24,30,59,30,68,41,49,74,0,74,13,58,45,58,51,49,17,49,7,37)],fill='#00e5ff')
for x in range(39,75,8):draw.line((4*x,156,4*(x+5),156),'white',12)
icon.save(cache/'app.ico',sizes=[(i,i) for i in (16,32,48,64,128,256)])
def compile_cs(src,target,*args):
    subprocess.run([os.environ['WINDIR']+r'\Microsoft.NET\Framework64\v4.0.30319\csc.exe',
        '/nologo','/target:winexe','/platform:x64','/optimize+',r'/win32icon:desktop\cache\app.ico',
        r'/win32manifest:desktop\app.manifest','/out:'+str(target),*args,str(Path('desktop')/(src+'.cs'))],check=True)

exe=cache/'SIXARO.exe'
compile_cs('Game',exe,*['/r:'+str(cache/x) for x in dlls])
if '--compile' in sys.argv:sys.exit()
if '--reuse-web' not in sys.argv:
    subprocess.run(['npm.cmd','run','build'],cwd='frontend',check=True)
node=Path(subprocess.check_output(['node','-p','process.execPath'],text=True).strip())
if subprocess.check_output([node,'-p','process.version+process.arch'],text=True).strip()!='v22.21.0x64':
    raise ValueError('Update pinned Node license and retest before changing Node versions')
license_file=cache/'node-LICENSE.txt'
if not license_file.exists():
    urllib.request.urlretrieve('https://raw.githubusercontent.com/nodejs/node/v22.21.0/LICENSE',license_file)
if hashlib.sha256(license_file.read_bytes()).hexdigest()!='e991d81497a85bb24fc6bffae0a3637a6accd6c6bc5ce1f2c5698bd555cf9d49':
    raise ValueError('Node license mismatch')
subprocess.run([node,'--input-type=module','-e',"""
import {rolldown} from 'rolldown'
const build=await rolldown({input:'authority.mjs',platform:'node'})
await build.write({format:'esm',file:'../desktop/cache/authority.mjs'})
await build.close()
"""],cwd='frontend',check=True)
payload=cache/'payload.zip'
with zipfile.ZipFile(payload,'w',zipfile.ZIP_DEFLATED,compresslevel=5) as z:
    def add(p,dest=None):z.write(p,str(dest or p).replace('\\','/'))
    for f in [exe,*[cache/x for x in dlls]]:add(f,f.name)
    z.writestr('WebView2Loader.dll',sdk.read('build/native/x64/WebView2Loader.dll'))
    z.writestr('licenses/WebView2.txt',sdk.read('LICENSE.txt'))
    for f in python.namelist():
        if f.startswith('pythonw') or f.endswith('._pth'):continue
        z.writestr('runtime/'+f,python.read(f))
    z.writestr('runtime/python313._pth','python313.zip\n.\n..\n')
    for d in ['numpy','numpy.libs','cv2','onnxruntime','websockets','packaging']:
        for f in (lib/d).rglob('*'):
            rel=f.relative_to(lib)
            if '_tests.' in f.name or f.name=='conftest.py':continue
            if not f.is_file() or set(rel.parts)&{'__pycache__','tests','datasets','include','tools','transformers','quantization','backend'}:continue
            if f.suffix in ('.py','.pyd','.dll','.txt') or 'LICENSE' in f.name:add(f,Path('runtime')/rel)
    for name in ['numpy','websockets','opencv_python','opencv_contrib_python','packaging','onnxruntime']:
        for d in lib.glob(name+'-*.dist-info'):
            for f in d.rglob('*'):
                if f.is_file() and ('license' in str(f).lower() or f.name=='METADATA'):add(f,Path('runtime')/f.relative_to(lib))
    add('frontend/node_modules/three/LICENSE','licenses/three.txt')
    add(next(lib.glob('ultralytics-*.dist-info/licenses/LICENSE')),'licenses/AGPL-3.0.txt')
    z.writestr('licenses/model.txt','best.onnx metadata: AGPL-3.0 License (https://ultralytics.com/license)')
    add(node,'runtime/node.exe')
    add(license_file,'licenses/node.txt')
    add('frontend/src/main.js')
    worker=(cache/'authority.mjs').read_text(encoding='utf8')
    assert './public/models/batter.glb' in worker
    z.writestr('frontend/authority.mjs',worker.replace('./public/models/batter.glb','../web/models/batter.glb'))
    server=Path('multiplayer_server.py').read_text(encoding='utf8')
    assert server.count("create_subprocess_exec('node',")==1
    server=server.replace("create_subprocess_exec('node',","create_subprocess_exec(str(ROOT/'runtime/node.exe'),")
    server=server.replace("stdout=asyncio.subprocess.PIPE,cwd=ROOT)","stdout=asyncio.subprocess.PIPE,cwd=ROOT,creationflags=0x08000000)")
    z.writestr('multiplayer_server.py',server)
    for f in ['launch.py','webcam_server.py','game/webcam_batting.py',
              'tracking/pen_motion_tracker.py','detection/onnx_swing_detector.py','detection/pen_detector.py',
              'runs/detect/runs/sixaro_pen/weights/best.onnx']:add(f)
    add('desktop/server.py','server.py')
    add('THIRD_PARTY_NOTICES.md')
    tracks=list(Path('frontend/dist/assets').glob('*.mp3'))
    if len(tracks)!=1 or hashlib.sha256(tracks[0].read_bytes()).hexdigest()!='46181fc33a89bf09f015ce0cbcb80bdbc77d48e6cb927f5845414d08e8ce57d6':
        raise ValueError('Rebuild with the original SIXARO recording')
    for f in Path('frontend/dist').rglob('*'):
        if f.suffix in ('.svg','.html','.css','.js','.glb','.mp3'):add(f,Path('web')/f.relative_to('frontend/dist'))
    (cache/'files').write_bytes('\n'.join(z.namelist()).encode())
    compile_cs('Setup',cache/'Uninstall.exe','/define:REMOVE','/r:System.IO.Compression.dll','/resource:'+str(cache/'files')+',files')
    add(cache/'Uninstall.exe','Uninstall.exe')
    print('Payload bytes',sum(i.file_size for i in z.infolist()))
setup=Path('desktop/SIXARO-Setup-1.0.0-rc.1-x64.exe')
compile_cs('Setup',setup,'/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/resource:'+str(payload)+',payload')
payload.unlink()
print('Setup bytes',setup.stat().st_size)
with setup.open('rb') as stream:
    digest=hashlib.file_digest(stream,'sha256').hexdigest()
setup.with_suffix('.exe.sha256').write_text(digest+'  '+setup.name+'\n',encoding='ascii')
