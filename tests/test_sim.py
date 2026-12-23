import os,unittest,sys,threading,json,copy
from pathlib import Path
from unittest.mock import patch
from http.client import HTTPConnection
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from simulation import *
import server as srv

class Physics(unittest.TestCase):
    def test_interval(self):
        b=[0,0,0,1,1,1]
        self.assertTrue(blocked((0,0,2),(0,0,-2),b))
        self.assertFalse(blocked((0,1,2),(0,1,-2),b))
        self.assertFalse(blocked((0,0,2),(0,0,1),b))
        self.assertTrue(blocked((1,1,1),(-1,-1,-1),b))
    def test_radiometry(self):
        near=optics((0,0,1),(0,0,0),[],40)
        far=optics((0,0,2),(0,0,0),[],40)
        self.assertEqual(near[2],4*far[2])
        self.assertEqual(optics((0,0,1),(0,0,0),[[0,0,.5,.25,.25,.12]],100)[0],0)
    def test_geometries(self):
        for k in range(4):
            for z in range(3):
                m=matrix(k,z,85)
                self.assertEqual(len(m),20)
                self.assertTrue(all(0<=s[0]<=1 for row in m for s in row))
                self.assertTrue(all(max(r[i][0] for r in m)>0 for i in range(48)))
    def test_hidden(self):
        a=fresh(1,1,21);b=fresh(1,1,-1)
        self.assertEqual(result(a),result(b))
        self.assertFalse({'target','seed'}&result(a).keys())
    def test_no_clearance(self):
        c=fresh(0,0,-1)
        for _ in range(20):advance(c)
        a=result(c)
        self.assertEqual(a['status'],'Unresolved')
        self.assertEqual(len(set(r['view'] for r in a['history'])),20)
        self.assertAlmostEqual(sum(a['p']),1)
        with self.assertRaises(ValueError):advance(c)
    def test_reweight(self):
        prior=[.45,.45,.10]
        gain,post=prediction(prior,[.90,0])
        self.assertGreater(gain,0);self.assertLess(post[0],prior[0])
        self.assertAlmostEqual(sum(post),1)
    def test_signal(self):
        c=fresh(0,0,1,100,'known')
        for i in range(20):
            advance(c)
            if c['steps'][-1]['hit']!=None:break
        self.assertEqual(result(c)['found'],1)
        self.assertFalse(result(c)['ranked'])
    def test_matched_experiment(self):
        x=benchmark(0,0,85)
        self.assertEqual(x['active']['runs'],384)
        self.assertEqual(x,benchmark(0,0,85))
        self.assertEqual(len(set(x['active']['plan'])),6)

class API(unittest.TestCase):
    def setUp(self):
        env=patch.dict(os.environ,{'SUPABASE_URL':'','SUPABASE_SECRET_KEY':'','VYRA_MODEL':'','N8N_TOKEN':''})
        env.start();self.addCleanup(env.stop)
        p=patch.object(srv,'repo',srv.Repository());p.start();self.addCleanup(p.stop)
    def change(self,op='start',rev=0,**kw):
        return srv.change(dict(tail='PX-101',bay=0,op=op,rev=rev,**kw))
    def test_state(self):
        self.change(site=-1)
        with self.assertRaises(RuntimeError):self.change('scan',0)
        self.assertEqual(self.change('run',1)['status'],'Scanning')
        with self.assertRaises(ValueError):self.change('review',2)
        self.assertEqual(srv.case_view('PX-101',1)['history'],[])
        self.assertEqual(srv.case_view('PX-102',0)['rev'],0)
    def test_batch(self):
        items=[dict(tail=a['id'],rev=0) for a in FLEET]
        self.assertEqual(len(srv.batch(items,1)),120)
        self.assertTrue(all(a['rev']==1 for a in srv.fleet()['fleet']))
        self.assertTrue(all(r['status']=='Skipped' for r in srv.batch(items,1)))
        self.assertEqual(len(srv.fleet()['log']),120)
    def test_review_webhook(self):
        self.change(site=0)
        c=srv.repo.data['PX-101']['bays']['0']
        c['steps']=[{'view':1,'hit':0}]
        with patch.dict(os.environ,{'N8N_TOKEN':'test','N8N_WEBHOOK_URL':'https://example.test/'}),patch.object(srv,'request',return_value={}) as send:
            self.assertEqual(self.change('review',1)['status'],'Reviewed')
            self.assertTrue(send.call_args.args[1]['simulation'])
            self.assertNotIn('seed',send.call_args.args[1])
    def test_ollama_constraints(self):
        with patch.dict(os.environ,{'VYRA_MODEL':'local'}),patch.object(srv,'request',return_value={'response':'{"view":999}'}):
            self.assertIsNone(srv.advise(analyse(fresh(2,1)))[0])
    def test_supabase_contract(self):
        with patch.dict(os.environ,{'SUPABASE_URL':'https://example.test','SUPABASE_SECRET_KEY':'test'}),patch.object(srv,'request') as req:
            store=srv.Repository()
            req.return_value=[{'tail':'PX-101','rev':2,'payload':srv.blank()}]
            store.load()
            row=copy.deepcopy(store.data['PX-101'])
            store.save('PX-101',row)
            self.assertIn('rev=eq.2',req.call_args.args[0])
            self.assertEqual(req.call_args.kwargs['method'],'PATCH')
            self.assertEqual(store.data['PX-101']['rev'],3)
    def test_bad_inputs(self):
        for d in [dict(site=48),dict(site=False),dict(power=0)]:
            with self.assertRaises(ValueError):self.change(**d)
    def test_http(self):
        with srv.ThreadingHTTPServer(('127.0.0.1',0),srv.Handler) as h:
            threading.Thread(target=h.serve_forever,daemon=True).start()
            try:
                def q(path,payload=None,origin=None):
                    c=HTTPConnection(*h.server_address,timeout=5)
                    headers={'Content-Type':'application/json'}
                    if origin:headers['Origin']=origin
                    c.request('POST' if payload else 'GET',path,json.dumps(payload) if payload else None,headers)
                    r=c.getresponse();b=r.read();c.close()
                    return r.status,b
                for path in ('/','/vendor/three.module.js','/hero2.png','/api/fleet','/api/case?tail=PX-101&bay=2','/api/benchmark?kind=0&bay=0&power=85'):
                    self.assertEqual(q(path)[0],200)
                self.assertEqual(q('/server.py')[0],404)
                d=dict(op='scan',bay=2,tail='PX-101',rev=0)
                self.assertEqual(q('/api/change',d,'https://example.test')[0],403)
                self.assertEqual(q('/api/change',d)[0],200)
                self.assertEqual(q('/api/change',d)[0],409)
            finally:h.shutdown()

class Coordination(unittest.TestCase):
    def test_slots(self):
        from operations import coordinate
        rows=[dict(r,bays=[{'status':'Ready','shots':0} for i in range(3)]) for r in FLEET]
        rows[0]['bays'][0].update(status='Signal found',signal=7,shots=1)
        ops=coordinate(rows)
        self.assertEqual(len(ops['findings'][0]['candidates']),29)
        self.assertEqual(ops['queue'][0]['task'],'Review signal')
        self.assertEqual(len(ops['queue']),360)
        occupied=set()
        for j in ops['queue']:
            for t in range(j['start'],j['finish']):
                for k in ((j['tail'],t),(j['station'],j['team'],t)):
                    self.assertNotIn(k,occupied)
                    occupied.add(k)
    def test_gateway(self):
        with patch.dict(os.environ,{'SUPABASE_URL':'','SUPABASE_SECRET_KEY':''}),patch.object(srv,'request') as req:
            r=srv.Repository();r.gateway=True;r.url=r.base='https://example.test/functions/v1/vyra-sync';r.headers={'X-Vyra-Token':'synthetic'}
            req.return_value=[]
            r.load()
            req.return_value=[{'tail':'PX-101','rev':1}]
            r.save('PX-101',srv.blank())
            self.assertEqual(req.call_args.args[0],r.base)
            self.assertEqual(r.data['PX-101']['rev'],1)
    def test_reference(self):
        ref=json.loads((srv.PUBLIC/'reference.json').read_text('utf8'))
        self.assertEqual(len(ref),48)
        for trial in ref:
            p=benchmark(MODELS.index(trial['model']),BAYS.index(trial['bay']),trial['power'])
            self.assertEqual(trial['active'],p['active']['hits'])
            self.assertEqual(trial['fixed'],p['sweep']['hits'])

