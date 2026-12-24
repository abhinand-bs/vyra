"""Budgeted simulation tools, four competing policies and a short-horizon referee."""
from collections import Counter
from math import log
import re
import secrets
import threading
from simulation import AIRCRAFT, BAYS, FLEET, REGISTRY, NAMES, validate

EXAMPLES = {
    'focus': ['localize a missing tool on one aircraft','inspect this aircraft only',
              'find the object here','search a single jet','concentrate on my selected plane',
              'focus search on this tail','locate the signal in this bay'],
    'peers': ['compare other aircraft of the same model','survey the entire type',
              'investigate matching aircraft across stations','compare the same variant',
              'scan all peers of this type','check sister jets and peers','cover this model fleet'],
    'station': ['survey every plane at this station','scan all aircraft at this base',
                'compare aircraft across the airport','check my whole station',
                'survey the local hangars','investigate all jets based here','scan the entire station'],
    'blind': ['reduce blind spots and weak sites','challenge the weakest coverage',
              'hunt for missed corners','investigate occluded locations',
              'maximize coverage of unseen sites','find gaps in sensitivity','check blind zones']
}

def tokens(s):
    return re.findall('[a-z]+',s.lower())

COUNTS={k:Counter(t for line in lines for t in tokens(line)) for k,lines in EXAMPLES.items()}
VOCAB=set().union(*COUNTS.values())

def route(text):
    validate(isinstance(text,str) and 0<len(text.strip())<=180,'Enter a short search goal')
    terms=[w for w in tokens(text) if w in VOCAB]
    validate(terms,'Choose a search goal using the examples below.')
    scores={k:sum(log((c[t]+1)/(sum(c.values())+len(VOCAB))) for t in terms) for k,c in COUNTS.items()}
    return max(scores,key=scores.get)

def candidates(tail,goal):
    anchor=REGISTRY[tail]
    if goal in ('focus','blind'):return [tail]
    key='kind' if goal=='peers' else 'station'
    return [tail]+[a['id'] for a in FLEET if a[key]==anchor[key] and a['id']!=tail]

def probability(case,v):
    return sum(p*e[0] for p,e in zip(case['p'],case['optics'][v]))

def outlook(case,view,remaining):
    q=case['optics']
    immediate=probability(case,view)
    options=[r['view'] for r in case['ranked'] if r['view']!=view] if remaining>=2 else []
    def second(w):
        return sum(p*(1-x[0])*y[0] for p,x,y in zip(case['p'],q[view],q[w]))
    best,next_view=max(((second(w),w) for w in options),default=(0,None))
    return immediate+best,next_view

def counsel(case,goal,remaining):
    ranked=case['ranked']
    info=max(ranked,key=lambda r:r['gain'])['view']
    q=case['optics']
    weak=[i for i,c in enumerate(case['cover']) if c<.8]
    def repair(v):
        return sum((1-case['cover'][i])*q[v][i][0] for i in weak)/max(1,len(weak))
    challenge=max(ranked,key=lambda r:repair(r['view']))['view']
    greedy=max(ranked,key=lambda r:probability(case,r['view']))['view']
    picks=[('Orbit',info),('Spectre',challenge),('Echo',greedy)]
    if case['suspect'] is not None:
        picks.append(('Atlas',max(ranked,key=lambda r:q[r['view']][case['suspect']][0])['view']))
    proposals=[]
    for v in dict.fromkeys(v for _,v in picks):
        gain=next(r['gain'] for r in ranked if r['view']==v)
        reach,fallback=outlook(case,v,remaining if goal in ('focus','blind') else 1)
        hit=probability(case,v)
        merit=(.75*repair(v)+.25*hit if goal=='blind' else
               .7*reach+.25*hit+.05*gain/6)
        proposals.append(dict(view=v,gain=gain,hit=round(hit,5),repair=round(repair(v),5),
             horizon=round(reach,5),fallback=fallback,score=round(merit,6),
             agents=[name for name,pick in picks if pick==v]))
    return sorted(proposals,key=lambda x:-x['score'])

def brief(tail,zone,goal,budget):
    a=REGISTRY[tail]
    return dict(tail=tail,bay=zone,goal=goal,budget=budget,tails=candidates(tail,goal),
                aircraft=AIRCRAFT[a['kind']],station=a['station'],zone=BAYS[zone])

class Mission:
    def __init__(self,plan):
        self.id=secrets.token_hex(12)
        self.plan=plan
        self.steps=[]
        self.lock=threading.Lock()
        self.end=None

    def report(self):
        return dict(id=self.id,plan=self.plan,steps=self.steps.copy(),end=self.end,
                    remaining=self.plan['budget']-len(self.steps))

    def step(self,read,capture):
        p=self.plan
        remaining=p['budget']-len(self.steps)
        if self.end or remaining<=0:return
        counts=Counter(s['tail'] for s in self.steps)
        open_cases=[]
        for t in p['tails']:
            case=read(t,p['bay'])
            if case['ranked'] and not (p['goal']=='blind' and case['weak']==0):
                open_cases.append(case)
        if not open_cases:
            self.end='No eligible searches remain. Existing evidence was preserved.'
            return
        def priority(c):
            return (counts[c['tail']],len(c['history']),-c['weak'],-c['entropy'])
        case=min(open_cases,key=priority)
        votes=counsel(case,p['goal'],remaining)
        pick=votes[0]
        t=case['tail']
        response=capture(dict(tail=t,bay=p['bay'],op='scan',rev=case['rev'],view=pick['view']),
                         mission_id=self.id)
        site=response['found']
        self.steps.append(dict(tail=t,view=pick['view'],options=votes,eligible=len(open_cases),
                before=case['entropy'],after=response['entropy'],weakBefore=case['weak'],
                weak=response['weak'],signal=None if site is None else NAMES[site],
                status=response['status'],revision=response['rev'],webhook=response.get('webhook')))
        if site is not None and len(p['tails'])==1:self.end='Signal recorded. Human review required.'
        elif len(open_cases)==1 and not response['ranked']:self.end='Search ended. Inspect the evidence.'
        elif p['goal']=='blind' and response['weak']==0:self.end='Sensitivity target reached. Human review still applies.'
        elif remaining==1:self.end='Camera budget spent. Misses do not establish an empty bay.'

def handle(repo,request,read,capture):
    op=request.get('op')
    validate(op in ('plan','step','latest','stop'),'Unknown mission tool')
    with repo.lock:
        mission=repo.mission
        if op=='latest':return mission.report() if mission else None
        if op=='plan':
            t,z,n=request.get('tail'),request.get('bay'),request.get('budget')
            validate(isinstance(t,str) and t in REGISTRY and type(z)==int and z in range(3))
            validate(type(n)==int and 1<=n<=30,'Choose 1–30 captures')
            goal=route(request.get('text'))
            if mission and mission.lock.locked():raise RuntimeError('Capture in progress')
            repo.mission=Mission(brief(t,z,goal,n))
            return repo.mission.report()
        validate(mission and request.get('id')==mission.id,'Plan changed. Reload agent control.')
        if not mission.lock.acquire(False):raise RuntimeError('Capture already in progress')
    try:
        if op=='stop':
            if not mission.end:mission.end='Stopped by operator. Captured evidence retained.'
        elif request.get('cursor')!=len(mission.steps):
            raise RuntimeError('Mission updated. Reload agent control.')
        else:mission.step(read,capture)
        return mission.report()
    finally:mission.lock.release()
