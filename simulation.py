"""Synthetic search laboratory. Hidden truth belongs ONLY to the sensor simulator."""
from functools import lru_cache
from math import hypot, log2, prod, cos, radians
import secrets, random, hashlib

import json
from pathlib import Path
AIRCRAFT=json.loads((Path(__file__).parent/'public'/'aircraft.json').read_text('utf8'))
MODELS=[a['model'] for a in AIRCRAFT]
CLASSES=['Widebody jet','Narrowbody jet','Business jet','Turboprop']
BASES=['Bengaluru','Mumbai','Hyderabad','Delhi','Kochi','Chennai']
BAYS=['Engine bay','Wing root','Tail section']
FLEET=[dict(id=f'PX-{101+i}',model=MODELS[i%4],kind=i%4,category=CLASSES[i%4],
            station=BASES[(i+i//4)%6],hangar=f'H{1+i//4:02d}') for i in range(120)]
REGISTRY={r['id']:r for r in FLEET}
SITES=[(round((i%8-3.5)*.105,4),round((2.5-i//8)*.10,4),0.) for i in range(48)]
NAMES=[chr(65+i//8)+str(1+i%8) for i in range(48)]
VIEWS=[(x,y,.72) for y in (.39,.13,-.13,-.39) for x in (-.62,-.31,0,.31,.62)]
def validate(x,msg='Invalid request'):
    if not x:raise ValueError(msg)

def layout(kind,bay):
    # Centre and full extents in metres. Every occluder is also rendered by the client.
    delta=.026*(kind-1.5)
    b=[[-.20+delta,.008,.19,.09,.52,.12],[.195,.12,.23,.11,.34,.11],
       [.06,-.175+delta,.17,.43,.074,.13],[-.12,.2,.13,.27,.052,.086],
       [.33,-.147,.13,.064,.29,.09]]
    if bay==1:b=[[x,-y,z,w,h,d] for x,y,z,w,h,d in b]+[[.035,.05,.27,.04,.49,.044]]
    if bay==2:b=[[-x,-y,z*.78,w,.76*h,d] for x,y,z,w,h,d in b]+[[.0,.117,.264,.50,.062,.074]]
    if kind==2:b.pop(1)
    if kind==3:b.append([-.31,-.05,.24,.28,.048,.071])
    return [[round(v,5) for v in box] for box in b]

def blocked(a,b,box):
    """Segment vs axis-aligned box using three slabs, including parallel segments."""
    lo,hi=0.,1.
    for j in range(3):
        d=b[j]-a[j];v=box[j]-a[j];r=box[j+3]/2
        if abs(d)<1e-10:
            if abs(v)>r:return False
        else:
            s,t=(v-r)/d,(v+r)/d
            lo=max(lo,min(s,t));hi=min(hi,max(s,t))
            if lo>hi:return False
    return True

def optics(camera,site,boxes,power):
    # Co-located camera and point light looking at centre. Five sampled target points.
    axis=[-v/hypot(*camera) for v in camera]
    dist=hypot(*(a-b for a,b in zip(camera,site)))
    cosine=camera[2]/dist
    light=power/100*cosine/dist**2
    pixels=.042*690*cosine/dist
    visible=0
    for dx,dy in [(0,0),(.021,0),(-.021,0),(0,.013),(0,-.013)]:
        end=(site[0]+dx,site[1]+dy,0)
        v=[a-b for a,b in zip(end,camera)]
        if sum(a*b for a,b in zip(axis,v))<cos(radians(33))*hypot(*v):continue
        if not any(blocked(camera,end,box) for box in boxes):visible+=1
    # An illustrative sensor response, not calibrated to an operational camera.
    q=.985*(visible/5)*min(1,light/.98)*min(1,pixels/27)
    return round(q,6),visible,round(light,3),round(pixels,1)

@lru_cache(maxsize=72)
def matrix(kind,bay,power):
    boxes=layout(kind,bay)
    return [[optics(c,s,boxes,power) for s in SITES] for c in VIEWS]

def fresh(kind,bay,target=None,power=85,seed=None):
    validate(type(kind)==int and kind in range(4) and type(bay)==int and bay in range(3))
    validate(type(power)==int and power in (40,65,85,100))
    validate(target is None or type(target)==int and -1<=target<48,'Unknown challenge site')
    return dict(kind=kind,bay=bay,target=secrets.randbelow(48) if target is None else target,
                power=power,seed=seed or secrets.token_hex(12),steps=[],review=False)

def observe(case,v):
    """Only this function sees the hidden placement during a scan."""
    k=case['target']
    if k<0:return None
    p=matrix(case['kind'],case['bay'],case['power'])[v][k][0]
    draw=int.from_bytes(hashlib.sha256(f"{case['seed']}:{v}".encode()).digest()[:8],'big')/2**64
    return k if draw<p else None

def entropy(p):
    return -sum(q*log2(q) for q in p if q>0)

def prediction(p,q):
    negatives=[a*(1-b) for a,b in zip(p,q+[0.])]
    total=sum(negatives)
    post=[x/total for x in negatives] if total else p
    # A positive in this synthetic imager localises one site (zero remaining entropy).
    return entropy(p)-total*entropy(post),post

def geometry(b):
    b['optics']=matrix(b['kind'],b['bay'],b['power'])
    b['q']=[[x[0] for x in row] for row in b['optics']]
    return 'Atlas','Geometry',f"{len(layout(b['kind'],b['bay']))} occluders · 4,800 sampled rays per layout."
def vision(b):
    b['used']=[s['view'] for s in b['steps']]
    b['found']=next((s['hit'] for s in b['steps'] if s['hit'] is not None),None)
    b['remaining']=[v for v in range(len(VIEWS)) if v not in b['used']]
    f=b['found']
    return 'Vision','Sensor',f'Signal at {NAMES[f]}. Verify the simulated return.' if f is not None else f"{len(b['used'])} angles sampled. No positive return."
def posterior(b):
    p=[.9/48]*48+[.1];b['history']=[]
    for s in b['steps']:
        v=s['view'];gain,miss=prediction(p,b['q'][v])
        p=miss if s['hit'] is None else [float(i==s['hit']) for i in range(49)]
        b['history'].append(dict(**s,gain=round(gain,3),bits=round(entropy(p),3)))
    b['p']=p
    return 'Echo','Belief update',f'{entropy(p):.2f} bits of uncertainty across 48 sites and an empty-bay hypothesis.'
def challenge(b):
    b['cover']=[1-prod(1-b['q'][v][k] for v in b['used']) for k in range(48)]
    b['weak']=[k for k,c in enumerate(b['cover']) if c<.8]
    b['suspect']=None if b['found'] is not None else max(b['weak'],key=lambda i:b['p'][i],default=None)
    s=b['suspect']
    return 'Spectre','Challenge',f'{NAMES[s]} is still plausible. Sampled sensitivity here is {b["cover"][s]:.0%}.' if s is not None else 'No additional weak-site challenge. This is not a safety decision.'
def planner(b):
    options=[]
    if b['found'] is None:
        for v in b['remaining']:
            gain,_=prediction(b['p'],b['q'][v])
            s=b['suspect'];bonus=0 if s is None else .22*b['q'][v][s]
            options.append(dict(view=v,gain=round(gain,4),score=round(gain+bonus,4)))
    b['ranked']=sorted(options,key=lambda x:-x['score'])
    top=b['ranked'][0] if options else None
    return 'Orbit','View planning',f"Angle {top['view']+1:02d} · expected gain {top['gain']:.2f} bits, before challenge weighting." if top else 'Planning stopped. Review the recorded evidence.'
def governor(b):
    b['status']='Reviewed' if b['review'] else 'Signal found' if b['found'] is not None else 'Unresolved' if not b['remaining'] else 'Scanning' if b['steps'] else 'Ready'
    return 'Veritas','Review',('Human review recorded.' if b['review'] else 'Unresolved inspections remain open.' if b['found'] is None else 'Human review required.')+' Simulation only.'

def analyse(case):
    # Observation boundary: neither target position nor random seed is available to the six roles.
    b={k:case[k] for k in ('kind','bay','steps','power','review')}
    b['trace']=[dict(zip(('name','role','text'),agent(b))) for agent in (geometry,vision,posterior,challenge,planner,governor)]
    return b

def advance(case,view=None):
    b=analyse(case)
    validate(b['ranked'],'Search ended. Start a new challenge.')
    if view is None:view=b['ranked'][0]['view']
    validate(type(view)==int and view in b['remaining'],'Select an unused angle')
    case['steps'].append(dict(view=view,hit=observe(case,view)))

def result(case):
    b=analyse(case);r=b['ranked']
    preview=r[0]['view'] if r else b['used'][-1]
    return {**{k:b[k] for k in ('bay','kind','power','review','trace','history','status','ranked','suspect','found','cover','p')},
         'coverage':round(100*sum(b['cover'])/48,1),'weak':len(b['weak']),'entropy':round(entropy(b['p']),3),
         'preview':preview,'optics':b['optics'],'boxes':layout(b['kind'],b['bay']),'sites':SITES,'cameras':VIEWS}

def benchmark(kind,bay,power):
    # Matched sensor draws, same budget and target for both policies. All 48 occupied sites.
    plans={}
    for policy in ['sweep','active']:
        case=fresh(kind,bay,-1,power,'reference')
        for i in range(6):advance(case,i if policy=='sweep' else None)
        plans[policy]=[s['view'] for s in case['steps']]
    out={}
    for policy,plan in plans.items():
        hits=[]
        for target in range(48):
            for seed in range(8):
                case=fresh(kind,bay,target,power,f'{target}-{seed}')
                hits.append(next((i+1 for i,v in enumerate(plan) if observe(case,v)!=None),7))
        out[policy]=dict(plan=plan,hits=sum(x<7 for x in hits),runs=len(hits),mean=round(sum(min(x,6) for x in hits)/len(hits),2))
    return out

