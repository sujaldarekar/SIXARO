"""Private SIXARO rooms. Independent of the local webcam service."""
import argparse
import socket
from contextlib import asynccontextmanager
import asyncio
from collections import deque
import ipaddress
import json
import re
import secrets
import ssl
import time
from pathlib import Path

from websockets.asyncio.server import serve
from websockets.exceptions import ConnectionClosed

ROOT = Path(__file__).resolve().parent
TEAMS = 'IND AUS ENG NZ SA PAK SL BAN AFG WI'.split()
ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
rooms, attempts = {}, {}
lan_urls = []
now = time.monotonic


def check(ok):
    if not ok:
        raise ValueError('Request refused')


def limit(queue, n, window):
    t = now()
    while queue and t - queue[0] >= window:
        queue.popleft()
    check(len(queue) < n)
    queue.append(t)


def decode(raw):
    check(isinstance(raw, str) and len(raw) <= 1024)
    m = json.loads(raw)
    check(type(m) is dict and type(m.get('v')) is int and m['v'] == 1)
    check(type(m.get('seq')) is int and 0 < m['seq'] < 2**53)
    check(isinstance(m.get('type'), str))
    return m


def fields(m, *keys):
    check(set(m) == {'v','type','seq',*keys})


class Seat:
    def __init__(self, ws, name, team):
        check(isinstance(name, str) and re.fullmatch('[a-zA-Z0-9 _-]{1,20}', name) and name.strip())
        check(team in TEAMS)
        self.name, self.team, self.ws = name.strip(), team, ws
        self.id, self.token = secrets.token_hex(10), secrets.token_urlsafe(32)
        self.ready, self.seq, self.recent = False, 0, deque()

    def public(self):
        return dict(name=self.name, team=self.team, id=self.id, ready=self.ready, online=self.ws is not None)


class Room:
    def __init__(self, host, overs, running):
        check(type(overs) is int and 1 <= overs <= 50 and running in ('Manual','Assisted'))
        self.code = ''.join(secrets.choice(ALPHABET) for _ in range(8))
        while self.code in rooms:
            self.code = ''.join(secrets.choice(ALPHABET) for _ in range(8))
        self.id = secrets.token_hex(16)
        self.players, self.inputs = [host], deque(maxlen=32)
        self.overs, self.running = overs, running
        self.stage, self.toss, self.first = 'lobby', None, None
        self.created = self.activity = now()
        self.lost, self.task, self.last = None, None, None
        self.seq = 0
        rooms[self.code] = self

    def join(self, p):
        check(self.stage == 'lobby' and len(self.players) == 1)
        host = self.players[0]
        check(host.name.lower() != p.name.lower() and host.team != p.team)
        self.players.append(p)

    def packet(self, kind, **body):
        self.seq += 1
        return json.dumps(dict(v=1, seq=self.seq, type=kind, match=self.id, **body), separators=(',',':'))

    async def send(self, kind, **body):
        raw = self.packet(kind, **body)
        for p in self.players:
            ws = p.ws
            if ws:
                try:
                    await asyncio.wait_for(ws.send(raw), .4)
                except (ConnectionClosed, TimeoutError):
                    if p.ws is ws:
                        p.ws = None
                        self.lost = self.lost or now()
                        asyncio.create_task(ws.close())

    async def status(self):
        await self.send('room', players=[p.public() for p in self.players], stage=self.stage,
                        code=self.code, toss=self.toss, first=self.first, overs=self.overs,
                        running=self.running, paused=self.lost is not None, lan=lan_urls)

    def command(self, p, m):
        i = self.players.index(p)
        check(p.ws and m['seq'] > p.seq and m.get('match') == self.id and m.get('player') == p.id)
        p.seq = m['seq']
        limit(p.recent, 36, 1)
        t = m['type']
        base = ('match','player')
        if t in ('ready','start','leave','ping'):
            fields(m,*base)
        if t in ('leave','ping'):
            return t
        check(self.lost is None)
        if t == 'ready':
            check(self.stage == 'lobby')
            p.ready = not p.ready
        elif t == 'start':
            check(i == 0 and self.stage == 'lobby' and len(self.players)==2 and all(q.ready for q in self.players))
            self.stage, self.toss = 'toss', secrets.randbelow(2)
        elif t == 'choose':
            fields(m,*base,'choice')
            check(self.stage == 'toss' and i == self.toss and m['choice'] in ('Bat','Bowl'))
            self.first = 'Bat' if (i == 0) == (m['choice']=='Bat') else 'Bowl'
            self.stage = 'play'
        else:
            check(self.stage=='play' and self.last and not self.last['break'] and len(self.inputs)<32)
            check(type(m.get('id')) is int and m['id']==self.last['id'])
            batting = self.last['cards'][-1]['batting'] == (i==0)
            check(t in (('swing','run','cancel') if batting else ('aim','meter')))
            keys = {'aim':['key','value'],'swing':['direction','speed']}.get(t,[])
            fields(m,*base,'id',*keys)
            if t=='swing':
                check(self.last['moving'] and m['direction'] in ('LEFT','RIGHT','STRAIGHT'))
                check(type(m['speed']) in (float,int) and 0<=m['speed']<=400)
            elif t=='aim':
                check(self.last['waiting'] and m['key'] in ('plan','type','line','speed','length','strength'))
                check((type(m['value']) in (float,int) and 0<=m['value']<=1) if m['key']=='strength'
                      else isinstance(m['value'],str) and len(m['value'])<=20)
            elif t=='meter':
                check(self.last['waiting'])
            else:
                check(self.last['hit'] and self.running=='Manual')
            lag = min(90, max(0, getattr(p.ws,'latency',0)*500))
            self.inputs.append(dict(type=t, seat=i, lag=lag, id=m['id'], **{k:m[k] for k in keys}))
        self.activity = now()
        return t

    async def play(self):
        proc = None
        try:
            proc = await asyncio.create_subprocess_exec('node', str(ROOT/'frontend/authority.mjs'),
                stdin=asyncio.subprocess.PIPE,stdout=asyncio.subprocess.PIPE,cwd=ROOT)
            init = dict(first=self.first,overs=self.overs,running=self.running,
                        a=self.players[0].team,b=self.players[1].team)
            previous = now()
            while self.stage=='play':
                start=now()
                if self.lost is not None:
                    await asyncio.sleep(.1)
                    previous=now()
                    continue
                msg=dict(init=init,inputs=list(self.inputs),dt=min(.1,start-previous))
                self.inputs.clear()
                previous,init=start,None
                proc.stdin.write((json.dumps(msg)+'\n').encode())
                await proc.stdin.drain()
                data=json.loads(await asyncio.wait_for(proc.stdout.readline(),20))
                self.last=data
                if data['doneMatch']:
                    self.stage='finished'
                    self.activity=now()
                await self.send('state',state=data)
                await asyncio.sleep(max(0,.05-(now()-start)))
        except Exception as exc:
            print('Simulation failed',type(exc).__name__,flush=True)
            await self.close('Simulation unavailable')
        finally:
            if proc:
                if proc.returncode is None:
                    try:
                        proc.terminate()
                    except ProcessLookupError:
                        pass
                await proc.communicate()

    async def close(self, reason):
        if not rooms.pop(self.code,None):
            return
        self.stage='closed'
        if self.task and self.task is not asyncio.current_task():
            self.task.cancel()
            await asyncio.gather(self.task,return_exceptions=True)
        await self.send('ended',reason=reason)
        for p in self.players:
            if p.ws:
                await p.ws.close()


async def handler(ws):
    room = p = None
    try:
        check(ws.request.path=='/match')
        ip=ws.remote_address[0]
        check(ip in attempts or len(attempts)<2048)
        limit(attempts.setdefault(ip,deque()),24,60)
        m=decode(await asyncio.wait_for(ws.recv(),8))
        if m['type']=='restore':
            fields(m,'code','token')
            candidate=rooms.get(m['code'])
            if not candidate:
                await ws.close(1008,'Room expired. Create a new room.')
                return
            check(isinstance(m['token'],str))
            owner=next((q for q in candidate.players if secrets.compare_digest(q.token,m['token'])),None)
            check(owner and owner.ws is None)
            p,room=owner,candidate
            p.ws=ws
            if all(q.ws for q in room.players):
                room.lost=None
        else:
            check(m['type'] in ('create','join'))
            if not isinstance(m.get('name'),str) or not re.fullmatch('[a-zA-Z0-9 _-]{1,20}',m['name']) or not m['name'].strip():
                await ws.close(1008,'Use a name with 1-20 letters, digits, spaces, hyphens or underscores.')
                return
            p=Seat(ws,m.get('name'),m.get('team'))
            if m['type']=='create':
                fields(m,'name','team','overs','running')
                check(len(rooms)<8)
                room=Room(p,m['overs'],m['running'])
            else:
                fields(m,'name','team','code')
                candidate=rooms.get(m['code'])
                if not candidate:
                    await ws.close(1008,'Room code not found or expired. Ask the host for a current code.')
                    return
                if candidate.stage!='lobby' or len(candidate.players)>=2:
                    await ws.close(1008,'Room full or already playing.')
                    return
                host=candidate.players[0]
                if host.name.lower()==p.name.lower() or host.team==p.team:
                    await ws.close(1008,'Name or team already taken. Select a different name and team.')
                    return
                candidate.join(p)
                room=candidate
        p.seq=max(p.seq,m['seq'])
        await ws.send(room.packet('identity',player=p.id,seat=room.players.index(p),token=p.token,
                                  code=room.code,ack=p.seq))
        await room.status()
        if room.last:
            await ws.send(room.packet('state',state=room.last))
        # Count malformed and stale packets even when command validation exits early.
        incoming = deque()
        async for raw in ws:
            limit(incoming, 48, 1)
            try:
                check(p.ws is ws)
                t=room.command(p,decode(raw))
                if t=='leave':
                    await room.close('Player left')
                    return
                if t=='ping':
                    await ws.send(room.packet('pong',ack=p.seq))
                elif t in ('start','ready','choose'):
                    await room.status()
                    if t=='choose':
                        room.task=asyncio.create_task(room.play())
            except (ValueError,KeyError,TypeError,RecursionError):
                await ws.send(room.packet('error',reason='Invalid or stale command'))
                if len(p.recent)>=36:
                    await ws.close(1008)
    except (KeyError,ValueError,TypeError,TimeoutError,RecursionError):
        await ws.close(1008,'Invalid session, team, room or capacity')
    except ConnectionClosed:
        pass
    finally:
        if room and p and p.ws is ws and room.stage!='closed':
            p.ws=None
            room.inputs.clear()
            room.lost=room.lost or now()
            await room.status()


async def expire():
    while True:
        await asyncio.sleep(2)
        for room in list(rooms.values()):
            if (room.lost and now()-room.lost>60 or now()-room.activity>(60 if room.stage=='finished' else 900)
                    or now()-room.created>21600):
                await room.close('Room expired')
        for ip,q in list(attempts.items()):
            if not q or now()-q[-1]>60:
                attempts.pop(ip,None)


def lan_addresses():
    networks = [ipaddress.ip_network(cidr) for cidr in
                ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16')]
    try:
        addresses = socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)
    except OSError:
        return []
    return sorted({addr[4][0] for addr in addresses
                   if any(ipaddress.ip_address(addr[4][0]) in n for n in networks)})


def health(connection, request):
    if request.path == '/health':
        bound = ['127.0.0.1', *(url.split('/')[2].split(':')[0] for url in lan_urls)] if connection.remote_address[0]=='127.0.0.1' else []
        return connection.respond(200, 'SIXARO match v1\n'+'\n'.join(bound))


@asynccontextmanager
async def service(hosts, port=8770, ctx=None, extra_origins=()):
    origins=['http://127.0.0.1:5173','http://localhost:5173',*extra_origins]
    # The launcher passes a list. Explicit CLI bindings stay fixed.
    dynamic = isinstance(hosts,list)
    servers = {}
    tasks = []

    async def refresh(addresses,initial=False):
        for ip in servers.keys()-set(addresses):
            servers.pop(ip).close()
        for ip in addresses:
            if ip in servers:
                continue
            try:
                servers[ip] = await serve(handler,ip,port,origins=origins,ssl=ctx,max_size=1024,
                    process_request=health,max_queue=16,ping_interval=5,ping_timeout=8,
                    close_timeout=2,compression=None)
            except OSError as exc:
                if initial:
                    raise
                print(f'SIXARO cannot listen on {ip}:{port}: {exc}',flush=True)
        if dynamic:
            urls=[f'ws://{ip}:{port}' for ip in servers if ip!='127.0.0.1']
            if urls!=lan_urls:
                lan_urls[:]=urls
                print('Guest LAN URL:', ', '.join(urls) or 'No private network',flush=True)
                for room in list(rooms.values()):
                    if room.stage=='lobby':
                        await room.status()

    async def monitor():
        while True:
            await asyncio.sleep(5)
            await refresh(['127.0.0.1', *await asyncio.to_thread(lan_addresses)])

    try:
        await refresh(hosts if dynamic else [hosts],initial=True)
        tasks.append(asyncio.create_task(expire()))
        if dynamic:
            tasks.append(asyncio.create_task(monitor()))
        yield
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks,return_exceptions=True)
        for server in servers.values():
            server.close()
        for room in list(rooms.values()):
            await room.close('Match server stopped')
        await asyncio.gather(*(s.wait_closed() for s in servers.values()))
        lan_urls.clear()


async def main():
    cli=argparse.ArgumentParser()
    cli.add_argument('--host', default='127.0.0.1')
    cli.add_argument('--port',type=int,default=8770)
    cli.add_argument('--cert')
    cli.add_argument('--key')
    cli.add_argument('--origin',action='append',default=[])
    opt=cli.parse_args()
    addr=ipaddress.ip_address(opt.host)
    if opt.port in (5173,8765) or not 1024<=opt.port<=65535:
        cli.error('Choose a separate port between 1024 and 65535')
    ctx=None
    if opt.cert:
        ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(opt.cert,opt.key)
    if not ctx and not (addr.is_loopback or any(addr in ipaddress.ip_network(net) for net in
          ['10.0.0.0/8','172.16.0.0/12','192.168.0.0/16'])):
        cli.error('Plain WebSocket requires a specific private IPv4 or loopback address')
    async with service(opt.host,opt.port,ctx,opt.origin):
        print('SIXARO match service',opt.host,opt.port,flush=True)
        await asyncio.Future()


if __name__=='__main__':
    asyncio.run(main())
