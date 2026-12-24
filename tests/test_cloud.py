"""Verify the public service without touching an operator's configuration."""
import unittest, subprocess, sys
from pathlib import Path

class HostedDemo(unittest.TestCase):
    def test_separate_sessions(self):
        subprocess.run([sys.executable, '-c', """
import cloud, threading, json, os
from http.client import HTTPConnection
os.environ['RENDER_EXTERNAL_HOSTNAME']='example.test'
with cloud.application(('127.0.0.1',0)) as http:
    threading.Thread(target=http.serve_forever,daemon=True).start()
    def query(path,cookie='',data=None,origin='https://example.test'):
        client=HTTPConnection(*http.server_address,timeout=8)
        client.request('GET' if data is None else 'POST',path,
            json.dumps(data) if data is not None else None,
            {'Cookie':cookie,'Origin':origin,'Content-Type':'application/json'})
        response=client.getresponse()
        payload=response.read()
        return response.status,response.getheader('Set-Cookie','').split(';')[0],payload
    assert query('/healthz')[0]==200 and query('/')[0]==200
    assert query('/operator.local.json')[0]==404
    _,a,fleet=query('/api/fleet')
    _,b,_=query('/api/fleet')
    assert a and b and a!=b and json.loads(fleet)['hosted']
    items={'bay':0,'items':[{'tail':'PX-101','rev':0},{'tail':'PX-102','rev':0}]}
    assert query('/api/batch',a,items,'https://bad.example')[0]==403
    assert query('/api/batch',a,items)[0]==200
    for cookie,rev in [(a,1),(b,0)]:
        rows=json.loads(query('/api/fleet',cookie)[2])['fleet']
        assert [r['rev'] for r in rows[:2]]==[rev,rev]
    spec=dict(op='plan',tail='PX-101',budget=1,bay=1,text='survey my station')
    code,_,raw=query('/api/mission',a,spec)
    assert code==200
    step=dict(op='step',id=json.loads(raw)['id'],cursor=0)
    code,_,raw=query('/api/mission',a,step)
    assert code==200 and len(json.loads(raw)['steps'])==1
    assert query('/api/mission',b,dict(op='latest'))[2]==b'null'
    assert query('/api/mission',b,step)[0]==400
    code,_,raw=query('/api/hangar',a,dict(station='Bengaluru',slots=[[71,74,21],[41,43,15],[36,36,11]],margin=2))
    assert code==200 and len(json.loads(raw)['assigned'])==3
    http.shutdown()
"""],cwd=Path(__file__).resolve().parents[1],check=True,timeout=30)
