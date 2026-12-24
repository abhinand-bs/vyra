import unittest
from unittest.mock import patch
import mission
import server as srv
from simulation import AIRCRAFT,FLEET,REGISTRY
from operations import allocate

class AgentTests(unittest.TestCase):
    def setUp(self):
        store=patch.object(srv,'repo',srv.Repository())
        store.start()
        self.addCleanup(store.stop)

    def tool(self,**params):
        return mission.handle(srv.repo,params,srv.case_view,srv.change)

    def plan(self,text,n=5):
        return self.tool(op='plan',tail='PX-101',bay=0,budget=n,text=text)

    def step(self,s):
        return self.tool(op='step',id=s['id'],cursor=len(s['steps']))

    def test_types(self):
        self.assertEqual(len(AIRCRAFT),4)
        for i,x in enumerate(AIRCRAFT):
            self.assertTrue(x['url'].startswith('https://'))
            self.assertEqual(sum(a['model']==x['model'] for a in FLEET),30)
            self.assertEqual(x['model'],FLEET[i]['model'])

    def test_routing(self):
        for prompt,scope,size in [('locate the tool','focus',1),('check blind spots','blind',1),
            ('survey this station','station',20),('compare the same model','peers',30)]:
            p=self.plan(prompt)['plan']
            self.assertEqual((p['goal'],len(p['tails'])),(scope,size))
        for text in ['','XXX',[],1]:
            with self.assertRaises(ValueError):self.plan(text)
        for budget in [0,31,False]:
            with self.assertRaises(ValueError):self.plan('station',budget)

    def test_coverage_and_budget(self):
        s=self.plan('station',3)
        for _ in range(4):s=self.step(s)
        self.assertEqual(len(s['steps']),3)
        self.assertEqual(len(set(r['tail'] for r in s['steps'])),3)
        self.assertTrue(all(REGISTRY[r['tail']]['station']=='Bengaluru' for r in s['steps']))
        self.assertEqual(len(srv.fleet()['log']),3)
        self.assertTrue(s['end'])
        self.assertNotIn('seed',str(s))

    def test_miss_replans(self):
        srv.change(dict(tail='PX-101',op='start',rev=0,bay=0,site=-1))
        s=self.plan('focus',4)
        for _ in range(4):s=self.step(s)
        self.assertEqual(len(set(r['view'] for r in s['steps'])),4)
        self.assertEqual(s['steps'][0]['after'],s['steps'][1]['before'])
        self.assertTrue(all(r['signal'] is None for r in s['steps']))
        self.assertIsNone(s['steps'][-1]['options'][0]['fallback'])
        self.assertNotIn('Reviewed',str(s))

    def test_previously_found(self):
        srv.change(dict(tail='PX-101',op='start',rev=0,bay=0,site=0))
        srv.repo.data['PX-101']['bays']['0']['steps']=[dict(view=4,hit=0)]
        s=self.step(self.plan('focus'))
        self.assertEqual(s['steps'],[])
        self.assertTrue(s['end'])
        self.assertEqual(srv.repo.data['PX-101']['rev'],1)

    def test_wrong_revision(self):
        s=self.plan('station')
        self.step(s)
        with self.assertRaises(RuntimeError):self.step(s)
        self.plan('station')
        with self.assertRaises(ValueError):self.step(s)

    def test_counterfactual(self):
        c=srv.case_view('PX-101',0)
        scores=mission.counsel(c,'focus',2)
        for o in scores:
            self.assertNotEqual(o['view'],o['fallback'])
            self.assertLessEqual(o['hit'],o['horizon'])
            self.assertLessEqual(o['horizon'],1)
        self.assertEqual(scores[0]['score'],max(r['score'] for r in scores))

    def test_hangar_assignment(self):
        d=dict(station='Bengaluru',slots=[[71,74,21],[41,43,15],[36,36,11]],margin=2)
        plan=allocate(srv.fleet(),d)
        jobs=plan['assigned']
        self.assertEqual(len(set(x['tail'] for x in jobs)),3)
        self.assertTrue(all(min(x['spare'][i])>=0 for i,x in enumerate(jobs)))
        self.assertEqual(len(plan['deferred']),17)
        d['margin']=6
        plan=allocate(srv.fleet(),d)
        self.assertGreater(plan['noFit'],0)
        self.assertIsNone(plan['assigned'][2])
        d['slots']=[[-1,0,0]]*3
        with self.assertRaises(ValueError):allocate(srv.fleet(),d)

    def test_packing_beats_greedy(self):
        d=dict(station='Bengaluru',slots=[[80,80,25],[36,36,12],[0,0,0]],margin=1)
        jobs=[dict(tail='PX-103',station='Bengaluru',kind=2,bay=0,task='Review',score=95),
              dict(tail='PX-101',station='Bengaluru',kind=0,bay=1,task='Scan',score=10)]
        result=allocate(dict(ops=dict(queue=jobs)),d)
        self.assertEqual([r and r['tail'] for r in result['assigned']],['PX-101','PX-103',None])
