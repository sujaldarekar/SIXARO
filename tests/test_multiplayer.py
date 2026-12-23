import asyncio
import json
import time
import unittest
from websockets.asyncio.client import connect
from websockets.asyncio.server import serve
from websockets.exceptions import ConnectionClosed
import multiplayer_server as server


class Rooms(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        server.attempts.clear()
        self.srv = await serve(server.handler, '127.0.0.1', 0, max_size=1024)
        self.url = 'ws://127.0.0.1:%d/match' % self.srv.sockets[0].getsockname()[1]
        self.peers = []

    async def asyncTearDown(self):
        for r in list(server.rooms.values()):
            await r.close('test finished')
        self.srv.close()
        await self.srv.wait_closed()

    async def enter(self, **msg):
        ws = await connect(self.url)
        await ws.send(json.dumps(dict(v=1, seq=1, **msg)))
        self.peers.append(ws)
        return ws

    async def read(self, ws, kind):
        async with asyncio.timeout(12):
            while True:
                packet = json.loads(await ws.recv())
                if packet['type'] == kind:
                    return packet

    async def room(self):
        a = await self.enter(type='create', name='Alice', team='IND', overs=1, running='Manual')
        x = await self.read(a, 'identity')
        b = await self.enter(type='join', name='Bob', team='AUS', code=x['code'])
        y = await self.read(b, 'identity')
        return (a,x),(b,y)

    async def test_malformed_flood_is_bounded_before_command_validation(self):
        a = await self.enter(type='create', name='Alice', team='IND', overs=1, running='Manual')
        await self.read(a, 'identity')
        await self.read(a, 'room')
        with self.assertRaises(ConnectionClosed):
            for _ in range(49):
                await a.send('{')
                await a.recv()
        self.assertEqual(a.close_code, 1008)

    async def send(self, peer, seq, kind, **args):
        ws,p=peer
        data=dict(type=kind,v=1,seq=seq,match=p['match'],player=p['player'])
        data.update(args)
        await ws.send(json.dumps(data))

    async def test_identity_capacity_bad_code_and_cleanup(self):
        a,b=await self.room()
        self.assertNotEqual(a[1]['player'],b[1]['player'])
        for code in [a[1]['code'],'INVALID!']:
            w=await self.enter(type='join',name='Other',team='NZ',code=code)
            with self.assertRaises(ConnectionClosed):
                await w.recv()
        await self.send(a,2,'leave')
        await self.read(b[0],'ended')
        self.assertFalse(server.rooms)

    async def test_permissions_ready_and_order(self):
        a,b=await self.room()
        for peer,seq,action,kw in [(a,2,'start',{}),(b,2,'start',{}),(a,3,'ready',{'player':b[1]['player']}),(a,4,'award',{'runs':6}),(a,4,'ready',{}),(a,1,'ready',{})]:
            await self.send(peer,seq,action,**kw)
            await self.read(peer[0],'error')
        self.assertEqual(server.rooms[a[1]['code']].stage,'lobby')

    async def test_restore_ownership_and_authoritative_snapshot(self):
        a,b=await self.room()
        for peer in (a,b):
            await self.send(peer,2,'ready')
        await self.read(b[0],'room')
        room=server.rooms[a[1]['code']]
        async with asyncio.timeout(3):
            while not all(p.ready for p in room.players):
                await asyncio.sleep(.01)
        await self.send(a,3,'start')
        async with asyncio.timeout(3):
            while room.toss is None:
                await asyncio.sleep(.01)
        await self.send((a,b)[room.toss],4,'choose',choice='Bat' if room.toss==0 else 'Bowl')
        sa,sb=await asyncio.gather(*(self.read(p[0],'state') for p in (a,b)))
        self.assertEqual(sa,sb)
        self.assertNotIn('token',json.dumps(sa))
        await self.send(a,5,'meter',id=0)
        await self.read(a[0],'error')
        await self.send(b,5,'meter',id=0,power=1)
        await self.read(b[0],'error')
        await self.send(b,6,'meter',id=0)
        await asyncio.sleep(.18)
        await b[0].close()
        async with asyncio.timeout(2):
            while not room.lost:
                await asyncio.sleep(.01)
        await asyncio.sleep(.1)
        saved=room.last
        await asyncio.sleep(.18)
        self.assertEqual(room.last,saved)
        bad=await self.enter(type='restore',code=room.code,token='wrong')
        with self.assertRaises(ConnectionClosed):
            await bad.recv()
        w=await self.enter(type='restore',code=room.code,token=b[1]['token'])
        self.assertEqual((await self.read(w,'identity'))['seat'],1)
        state=await self.read(w,'state')
        self.assertEqual(state['match'],sa['match'])
        self.assertEqual(state['state']['cards'],saved['cards'])
        self.assertIsNotNone(state['state']['power'])

    async def test_bounded_latency_and_no_client_timestamps(self):
        class Delayed:
            latency = .48
        host = server.Seat(Delayed(),'Host','IND')
        guest = server.Seat(Delayed(),'Guest','NZ')
        r = server.Room(host,1,'Manual')
        r.join(guest)
        r.stage='play'
        r.last={'id':1,'moving':True,'break':False,'cards':[{'batting':True}]}
        msg=dict(v=1,seq=2,type='swing',match=r.id,player=host.id,id=1,direction='RIGHT',speed=310)
        try:
            r.command(host,msg)
            self.assertEqual(r.inputs[0]['lag'],90)
            for seq,extra in enumerate([{'speed':401},{'timestamp':0},{'id':0}],3):
                with self.assertRaises(ValueError):
                    r.command(host,{**msg,'seq':seq,**extra})
            self.assertEqual(len(r.inputs),1)
        finally:
            server.rooms.pop(r.code)

    async def test_limits_and_expiry(self):
        for msg in ['{}','null','[]','x'*1025,'{"v":2,"seq":1,"type":"join"}']:
            with self.assertRaises(ValueError):
                server.decode(msg)
        q=server.deque()
        server.limit(q,1,5)
        with self.assertRaises(ValueError):
            server.limit(q,1,5)
        a,b=await self.room()
        server.rooms[a[1]['code']].activity=time.monotonic()-901
        task=asyncio.create_task(server.expire())
        try:
            await self.read(b[0],'ended')
            self.assertFalse(server.rooms)
        finally:
            task.cancel()
