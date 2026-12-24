"""Fleet coordination layer. Rankings are for exercise sequencing only."""
from collections import defaultdict,Counter

def correlate(rows):
    # Group observations by geometry, zone and backplate coordinate.
    groups=defaultdict(list)
    for row in rows:
        for bay,z in enumerate(row['bays']):
            if z.get('signal') is not None:
                groups[row['model'],bay,z['signal']].append(row['id'])
    findings=[];requests=defaultdict(list)
    for (model,bay,site),sources in groups.items():
        candidates=[r['id'] for r in rows if r['model']==model and r['bays'][bay]['status'] in ('Ready','Scanning')]
        findings.append(dict(model=model,bay=bay,site=site,sources=sources,candidates=candidates))
        for tail in candidates:requests[tail,bay].append(dict(site=site,count=len(sources)))
    findings.sort(key=lambda f:-len(f['sources']))
    return findings,requests

def triage(rows,requests):
    jobs=[]
    for row in rows:
        for bay,z in enumerate(row['bays']):
            status=z['status'];matches=requests[row['id'],bay]
            if status=='Reviewed':continue
            if status=='Signal found':task,score,cost='Review signal',95,3
            elif status=='Unresolved':task,score,cost='Investigate',85,5
            elif status=='Scanning':task,score,cost='Continue search',45+z.get('weak',48)/4,2
            elif matches:task,score,cost='Compare peer',34,2
            else:task,score,cost='Initial survey',10,1
            peer=max((r['count'] for r in matches),default=0)
            jobs.append(dict(tail=row['id'],station=row['station'],bay=bay,kind=row['kind'],
                             task=task,score=round(score+min(10,peer*2)),minutes=cost,
                             related=len(matches),shots=z['shots'],weak=z.get('weak',48)))
    # Stable ordering keeps an operator's queue predictable.
    return sorted(jobs,key=lambda j:(-j['score'],j['bay'],j['tail']))

def dispatch(rows,jobs):
    # Greedy list scheduling for two simulated reviewers per station.
    stations=[]
    for name in sorted(set(a['station'] for a in rows)):
        entries=[a for a in rows if a['station']==name]
        active=[a for a in jobs if a['station']==name]
        ready=[0,0];tails={}
        for j in active:
            k=ready.index(min(ready))
            t=max(ready[k],tails.get(j['tail'],0))
            ready[k]=tails[j['tail']]=t+j['minutes']
            j.update(start=t,finish=ready[k],team=k+1)
        counts=Counter(z['status'] for a in entries for z in a['bays'])
        stations.append(dict(name=name,total=len(entries),todo=len(active),duration=max(ready),
                             counts=counts,covered=sum(z['shots']>0 for a in entries for z in a['bays'])))
    return stations

def coordinate(rows):
    findings,requests=correlate(rows)
    jobs=triage(rows,requests)
    stations=dispatch(rows,jobs)
    return dict(findings=findings,queue=jobs,stations=stations)



def allocate(report,config):
    from simulation import AIRCRAFT, BASES,validate,REGISTRY
    station=config.get('station')
    slots=config.get('slots')
    gap=config.get('margin')
    validate(station in BASES and type(slots)==list and len(slots)==3)
    validate(type(gap) in (int,float) and 0<=gap<=6)
    validate(all(type(s)==list and len(s)==3 and all(type(x) in (int,float) and 0<=x<=100 for x in s) for s in slots))
    eligible={}
    for job in report['ops']['queue']:
        if job['station']==station:eligible.setdefault(job['tail'],job)
    options=[]
    for tail,j in eligible.items():
        t=AIRCRAFT[j['kind']]
        need=[round(t['span']+2*gap,3),round(t['length']+2*gap,3),round(t['height']+gap,3)]
        spare=[[round(a-b,3) for a,b in zip(s,need)] for s in slots]
        fits=[i for i,room in enumerate(spare) if min(room)>=0]
        options.append(dict(tail=tail,kind=j['kind'],model=REGISTRY[tail]['model'],bay=j['bay'],
                            task=j['task'],score=j['score'],need=need,spare=spare,fits=fits))
    dp={0:(0,0,[])}
    for i,c in enumerate(options):
        updated=dp.copy()
        for mask,(score,space,jobs) in dp.items():
            for slot in c['fits']:
                if mask&(1<<slot):continue
                m=mask|(1<<slot)
                waste=slots[slot][0]*slots[slot][1]-c['need'][0]*c['need'][1]
                candidate=(score+c['score'],space-waste,jobs+[(slot,i)])
                if m not in updated or candidate[:2]>updated[m][:2]:updated[m]=candidate
        dp=updated
    score,space,jobs=max(dp.values(),key=lambda a:(len(a[2]),a[0],a[1]))
    assigned=[None]*len(slots)
    for slot,i in jobs:assigned[slot]=options[i]
    deferred=[c for i,c in enumerate(options) if not any(j==i for _,j in jobs)]
    return dict(station=station,slots=slots,margin=gap,assigned=assigned,deferred=deferred,
                score=round(score,2),noFit=sum(not c['fits'] for c in options))
