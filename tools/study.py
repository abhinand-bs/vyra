"""Recompute all matched-sensor trials for the reference study."""
import sys,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from simulation import MODELS,BAYS,benchmark
def run():
    results=[]
    for m,model in enumerate(MODELS):
        for z,zone in enumerate(BAYS):
            for power in (40,65,85,100):
                result=benchmark(m,z,power)
                a,s=result['active'],result['sweep']
                results.append(dict(model=model,bay=zone,power=power,active=a['hits'],fixed=s['hits'],runs=a['runs'],active_views=a['mean'],fixed_views=s['mean']))
    return results
if __name__=='__main__':
    r=run()
    (root/'public'/'reference.json').write_text(json.dumps(r,indent=2),encoding='utf8')
    print({k:sum(x[k] for x in r) for k in ('runs','active','fixed')})
    print('Adaptive wins',sum(x['active']>x['fixed'] for x in r),'of',len(r))

