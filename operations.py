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

