"""Run with the QA install's embedded Python from its root. Local clients only."""
import asyncio
import json
from pathlib import Path
from statistics import median
import sys
from time import monotonic, process_time

from websockets.asyncio.client import connect
from websockets.asyncio.server import serve
import multiplayer_server as server


async def benchmark():
    root = Path.cwd()
    if not (root / 'SIXARO-QA-TEST').is_file() or not Path(sys.executable).is_relative_to(root/'runtime'):
        raise RuntimeError('Run with an isolated QA installation')
    async with serve(server.handler, '127.0.0.1', 0, max_size=1024) as service:
        url = 'ws://127.0.0.1:%d/match' % service.sockets[0].getsockname()[1]
        async with connect(url) as a, connect(url) as b:
            async def read(peer, kind):
                async with asyncio.timeout(12):
                    while True:
                        raw = await peer.recv()
                        packet = json.loads(raw)
                        if packet['type'] == 'error':
                            raise RuntimeError('Unexpected protocol rejection')
                        if packet['type'] == kind:
                            return packet

            async def send(peer, seq, kind, **kw):
                auth = identities.get(peer, {})
                await peer.send(json.dumps(dict(v=1, seq=seq, type=kind, **auth, **kw)))

            identities = {}
            await send(a, 1, 'create', name='Alice', team='IND', overs=20, running='Manual')
            host = await read(a, 'identity')
            await send(b, 1, 'join', name='Bob', team='AUS', code=host['code'])
            for peer, identity in [(a, host), (b, await read(b, 'identity'))]:
                identities[peer] = {k: identity[k] for k in ('player', 'match')}
                await send(peer, 2, 'ready')
            async with asyncio.timeout(10):
                while not all(p.ready for p in server.rooms[host['code']].players):
                    await asyncio.sleep(.01)
            await send(a, 3, 'start')
            async with asyncio.timeout(10):
                while (toss := (await read(a, 'room'))['toss']) is None:
                    pass
            await send((a,b)[toss], 4, 'choose', choice='Bat' if toss==0 else 'Bowl')
            timings = []
            before = process_time()
            start = last = monotonic()
            seq = 5
            release = None
            while monotonic()-start < 120:
                x,y = await asyncio.gather(read(a,'state'), read(b,'state'))
                if x != y:
                    raise RuntimeError('Snapshot mismatch')
                now = monotonic()
                timings.append(1000*(now-last))
                last = now
                state = x['state']
                if state['break'] or state['doneMatch']:
                    release = None
                    continue
                if state['waiting'] and (release is None or now >= release):
                    bowler = b if state['cards'][-1]['batting'] else a
                    await send(bowler,seq,'meter',id=state['id'])
                    seq += 1
                    release = now + .6
                elif not state['waiting']:
                    release = None
            print('seconds,states,median ms,p99 ms,Python CPU seconds,commands',
                  monotonic()-start,len(timings),median(timings),sorted(timings)[int(.99*len(timings))],
                  process_time()-before,seq-5)
            await server.rooms[host['code']].close('Benchmark finished')


if __name__ == '__main__':
    asyncio.run(benchmark())
