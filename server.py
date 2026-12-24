"""VYRA | single-operator simulator with optional Supabase persistence."""
from pathlib import Path
import os,sys,time,datetime,json,copy,threading,webbrowser,mimetypes,secrets,contextvars
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.request import Request,urlopen
from urllib.parse import urlsplit,parse_qs
from urllib.error import HTTPError
from concurrent.futures import ThreadPoolExecutor
from simulation import AIRCRAFT,FLEET,REGISTRY,BAYS,fresh,advance,result,analyse,benchmark,validate,geometry,matrix

ROOT=Path(__file__).resolve().parent
PUBLIC=ROOT/'public'
def now():return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
def encode(x):return json.dumps(x,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode()
def request(url,data=None,headers=None,timeout=8,method=None):
    req=Request(url,data=encode(data) if data is not None else None,method=method,
        headers={'Content-Type':'application/json',**(headers or {})})
    with urlopen(req,timeout=timeout) as f:
        b=f.read(8000000)
        return json.loads(b) if b else None

class Repository:
    def __init__(self):
        self.url=os.getenv('SUPABASE_URL','').rstrip('/')
        self.secret=os.getenv('SUPABASE_SECRET_KEY','')
        self.mission=None
        self.data={};self.lock=threading.RLock();self.gateway=False;self.offline=False
        if bool(self.url)!=bool(self.secret):raise RuntimeError('Both Supabase variables are required')
        if self.url:
            u=urlsplit(self.url)
            if not (u.scheme=='https' or (u.scheme=='http' and u.hostname in ('127.0.0.1','localhost'))):
                raise RuntimeError('Use an HTTPS Supabase project URL or local Supabase')
            self.base=self.url+'/rest/v1/vyra_fleet'
            self.headers={'apikey':self.secret,'Prefer':'return=representation'}
            if self.secret.startswith('eyJ'):self.headers['Authorization']='Bearer '+self.secret
    def from_profile(self):
        path=ROOT/'operator.local.json'
        if not self.url and path.exists():
            profile=json.loads(path.read_text('utf8'))
            self.url=self.base=profile['url']
            validate(self.url.startswith('https://') and self.url.endswith('/functions/v1/vyra-sync'))
            self.gateway=True
            self.headers={'X-Vyra-Token':profile['token']}
    def load(self):
        if not self.url:return
        rows=request(self.base+('' if self.gateway else '?select=tail,rev,payload'),headers=self.headers)
        self.data={r['tail']:dict(r['payload'],rev=r['rev']) for r in rows if r['tail'] in REGISTRY}
    def save(self,tail,row):
        old=row['rev'];row['rev']+=1
        if self.url:
            try:
                doc=dict(tail=tail,rev=old+1,payload=row)
                saved=request(self.base,doc,self.headers) if self.gateway else request(self.base+(f'?tail=eq.{tail}&rev=eq.{old}' if old else ''),doc,self.headers,method='PATCH' if old else 'POST')
                if not saved:self.load();raise RuntimeError('Aircraft changed. Reload the fleet.')
            except HTTPError as e:
                if e.code==409:self.load();raise RuntimeError('Fleet changed. Reload.')
                raise
        self.data[tail]=row
repo=Repository()
def blank():return dict(rev=0,bays={},log=[])
def rowinfo(ac):
    row=repo.data.get(ac['id'],blank())
    summaries=[]
    for k in range(3):
        c=row['bays'].get(str(k))
        if c:
            b=analyse(c)
            summaries.append(dict(status=b['status'],shots=len(c['steps']),coverage=round(sum(b['cover'])*100/48),signal=b['found'],weak=len(b['weak']),nextView=b['ranked'][0]['view'] if b['ranked'] else None))
        else:summaries.append(dict(status='Ready',shots=0,coverage=0))
    statuses=[m['status'] for m in summaries]
    return dict(**ac,rev=row['rev'],bays=summaries,status=next((s for s in ('Signal found','Unresolved','Scanning','Reviewed') if s in statuses),'Ready'))
def fleet():
    with repo.lock:
        from operations import coordinate
        rows=[rowinfo(a) for a in FLEET]
        return dict(fleet=rows,types=AIRCRAFT,ops=coordinate(rows),zones=BAYS,storage='Offline session' if repo.offline else 'Supabase' if repo.url else 'Session memory',
            automation=bool(os.getenv('N8N_WEBHOOK_URL') and os.getenv('N8N_TOKEN')),model=bool(os.getenv('VYRA_MODEL')),
            log=sorted([e for r in repo.data.values() for e in r['log']],key=lambda x:x['t'],reverse=True)[:300])
def case_view(tail,bay):
    validate(tail in REGISTRY and type(bay)==int and bay in range(3))
    with repo.lock:
        r=repo.data.get(tail,blank())
        case=r['bays'].get(str(bay)) or fresh(REGISTRY[tail]['kind'],bay,-1)
        return dict(tail=tail,rev=r['rev'],started=str(bay) in r['bays'],**result(case))
def advise(b):
    """Optional local tool selection. A model can only choose one of the planner's top three views."""
    model=os.environ.get('VYRA_MODEL','')
    if not model:return None,'Entropy planner'
    options=b['ranked'][:3]
    try:
        prompt='In a synthetic camera simulation select one angle balancing gain in bits and challenge weight. Return only JSON with integer view. Options '+json.dumps(options)
        validate('cloud' not in model.lower())
        r=request('http://127.0.0.1:11434/api/generate',dict(model=model,prompt=prompt,stream=False,format='json',options=dict(temperature=0,num_predict=50)),timeout=15)
        v=json.loads(r['response'])['view'];validate(type(v)==int and v in [o['view'] for o in options])
        return v,'Local model + planner'
    except Exception:return None,'Planner · model unavailable'

def change(d,mission_id=None):
    tail=d.get('tail');bay=d.get('bay');op=d.get('op')
    validate(isinstance(tail,str) and tail in REGISTRY and type(bay)==int and bay in range(3))
    with repo.lock:
        row=copy.deepcopy(repo.data.get(tail,blank()))
        if d.get('rev')!=row['rev']:raise RuntimeError('Aircraft changed. Refresh before editing.')
        c=row['bays'].get(str(bay))
    kind=REGISTRY[tail]['kind'];label='';prior=0
    if op=='start':
        c=fresh(kind,bay,d.get('site'),d.get('power',85));row['bays'][str(bay)]=c
        label=f"Challenge started · {c['power']}% illumination"
    else:
        if not c and op in ('scan','run'):
            c=fresh(kind,bay);row['bays'][str(bay)]=c
        validate(c is not None,'Start a challenge first')
        prior=len(c['steps'])
        if op=='review':
            validate(not c['review'] and analyse(c)['found'] is not None,'A signal must be recorded first')
            c['review']=True;label='Simulated finding reviewed'
        elif op in ('scan','run'):
            validate(analyse(c)['ranked'],'Start a new challenge')
            method='Agent mission' if mission_id else 'Manual' if d.get('view') is not None else 'Entropy planner'
            for _ in range(1 if op=='scan' else 6):
                b=analyse(c)
                if not b['ranked']:break
                if op=='run':v,method=advise(b)
                else:v=d.get('view')
                advance(c,v)
            label=f"{method} · {len(c['steps'])-prior} new views"
        else:raise ValueError('Unknown action')
    b=analyse(c)
    entry=dict(id=secrets.token_hex(8),t=time.time(),stamp=now(),tail=tail,bay=bay,label=label,
               status=b['status'],views=c['steps'][prior:],rev=row['rev']+1)
    if mission_id:entry['mission']=mission_id
    row['log']=[entry,*row['log']][:100]
    with repo.lock:
        if repo.data.get(tail,blank())['rev']!=row['rev']:raise RuntimeError('Concurrent change. Refresh.')
        repo.save(tail,row)
        payload=case_view(tail,bay)
    hook=os.getenv('N8N_WEBHOOK_URL','');token=os.getenv('N8N_TOKEN','')
    if hook and token and (op=='review' or b['status'] in ('Signal found','Unresolved')):
        try:
            u=urlsplit(hook);validate(u.scheme=='https' or (u.scheme=='http' and u.hostname in ('127.0.0.1','localhost')))
            request(hook,dict(simulation=True,**entry),{'X-VYRA-Token':token},timeout=4)
            payload['webhook']='Webhook accepted'
        except Exception:payload['webhook']='Saved locally or in Supabase. Webhook delivery failed.'
    return payload

def batch(items,bay):
    validate(type(bay)==int and bay in range(3) and type(items)==list and 1<=len(items)<=120)
    validate(all(type(d)==dict and type(d.get('tail'))==str and d['tail'] in REGISTRY for d in items))
    validate(len({d['tail'] for d in items})==len(items))
    def one(d):
        try:
            r=change(dict(tail=d['tail'],rev=d.get('rev'),bay=bay,op='scan'))
            return dict(tail=d['tail'],status=r['status'],webhook=r.get('webhook'))
        except (RuntimeError,ValueError):return dict(tail=d['tail'],status='Skipped')
        except Exception:return dict(tail=d['tail'],status='Storage error')
    with ThreadPoolExecutor(4) as ex:
        futures=[ex.submit(contextvars.copy_context().run,one,item) for item in items]
        return [future.result() for future in futures]

class Handler(BaseHTTPRequestHandler):
    hosted=False
    def log_message(self,*a):pass
    def send(self,x,code=200,mime='application/json'):
        b=x if isinstance(x,bytes) else encode(x)
        self.send_response(code);self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(b)));self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('X-Frame-Options','DENY');self.send_header('Cache-Control','no-store' if 'json' in mime else 'no-cache')
        self.send_header('Referrer-Policy','no-referrer')
        self.end_headers();self.wfile.write(b)
    def handle_api(self):
        try:
            h=self.headers.get('Host')
            if not self.hosted and h not in ['127.0.0.1:'+str(self.server.server_port),'localhost:'+str(self.server.server_port)]:return self.send({'error':'Use local host'},403)
            u=urlsplit(self.path);p=u.path;q=parse_qs(u.query)
            if self.command=='POST':
                same_origin = ('https://'+os.environ.get('RENDER_EXTERNAL_HOSTNAME',h)) if self.hosted else 'http://'+h
                if self.headers.get('Origin') not in (None,same_origin) or self.headers.get_content_type()!='application/json':return self.send({'error':'Use same-origin JSON'},403)
                n=int(self.headers.get('Content-Length','0'));validate(0<n<8192)
                d=json.loads(self.rfile.read(n));validate(type(d)==dict)
                if p=='/api/mission':
                    from mission import handle
                    return self.send(handle(repo,d,case_view,change))
                if p=='/api/hangar':
                    from operations import allocate
                    return self.send(allocate(fleet(),d))
                if p=='/api/change':return self.send(change(d))
                if p=='/api/trend':
                    from trend import forecast
                    return self.send(forecast(d))
                if p=='/api/batch':return self.send(batch(d['items'],d['bay']))
            elif p=='/api/fleet':
                report=fleet()
                if self.hosted:report.update(hosted=True,storage='Private demo session')
                return self.send(report)
            elif p=='/api/case':return self.send(case_view(q['tail'][0],int(q['bay'][0])))
            elif p=='/api/benchmark':
                k=int(q['kind'][0]);bay=int(q['bay'][0]);power=int(q['power'][0])
                validate(k in range(4) and bay in range(3) and power in (40,65,85,100))
                return self.send(benchmark(k,bay,power))
            elif self.command=='GET':
                f=(PUBLIC/(p.lstrip('/') or 'index.html')).resolve()
                if f.is_relative_to(PUBLIC) and f.is_file():
                    return self.send(f.read_bytes(),200,{'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.woff2':'font/woff2'}.get(f.suffix,mimetypes.guess_type(str(f))[0] or 'application/octet-stream'))
            self.send(dict(error='Not found'),404)
        except (ConnectionResetError,BrokenPipeError,ConnectionAbortedError):pass
        except RuntimeError as e:self.send(dict(error=str(e)),409)
        except (KeyError,ValueError,TypeError,IndexError,OverflowError) as e:self.send(dict(error=str(e)[:120]),400)
        except Exception:self.send(dict(error='Backend unavailable. Check Supabase configuration and reload.'),503)
    do_GET=do_POST=handle_api

def main():
    if '--check' in sys.argv:
        from unittest import defaultTestLoader,TextTestRunner
        raise SystemExit(not TextTestRunner().run(defaultTestLoader.discover(str(ROOT/'tests'))).wasSuccessful())
    repo.from_profile()
    try:repo.load()
    except HTTPError as e:raise RuntimeError('Cloud access refused, status '+str(e.code)) from None
    except OSError:
        if not repo.gateway:raise
        print('Network unavailable. Temporary session only. Restart to reconnect.',flush=True)
        repo.url='';repo.offline=True
    port=int(os.getenv('VYRA_PORT','8790'))
    with ThreadingHTTPServer(('127.0.0.1',port),Handler) as http:
        url=f'http://127.0.0.1:{http.server_port}/'
        threading.Thread(target=http.serve_forever,daemon=True).start()
        try:
            for path in ('','app.js','airframe.js','app.css','api/fleet'):
                with urlopen(url+path,timeout=5) as f:assert f.status==200
            print('VYRA running at',url,'|',fleet()['storage'],'| Ctrl+C to exit',flush=True)
            if '--open' in sys.argv:webbrowser.open(url)
            while True:time.sleep(1)
        except KeyboardInterrupt:pass
        finally:http.shutdown()
if __name__=='__main__':main()

