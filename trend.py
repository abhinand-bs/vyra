"""A small, inspectable linear model fitted to synthetic or user-supplied cycles."""
from math import sqrt,isfinite
from random import Random
from simulation import REGISTRY,validate

def forecast(data):
    tail=data.get('tail')
    validate(isinstance(tail,str) and tail in REGISTRY,'Unknown aircraft')
    fault=data.get('scenario','baseline')
    validate(fault in ('baseline','wear','drift','import'),'Unknown scenario')
    limit=data.get('limit',4)
    validate(type(limit) in (float,int) and 1<=limit<=10,'Choose a threshold between 1 and 10')
    if fault=='import':
        ys=data.get('samples')
        validate(type(ys)==list and 12<=len(ys)<=100,'Provide 12 to 100 consecutive values')
        validate(all(type(y) in (int,float) and 0<=y<=50 and isfinite(y) for y in ys),'Use finite values from 0 to 50')
    else:
        rng=Random(tail)
        base=1.05+rng.random()*.6
        slope=.008+rng.random()*.009
        ys=[round(base+slope*x+rng.gauss(0,.065)+(.058*max(0,x-11) if fault=='wear' else .82*(x>=23) if fault=='drift' else 0),3) for x in range(36)]
    n=len(ys)
    window=ys[-16:]
    m=len(window)
    center=(m-1)/2
    avg=sum(window)/m
    ss=sum((x-center)**2 for x in range(m))
    slope=sum((x-center)*(y-avg) for x,y in enumerate(window))/ss
    fit=lambda i:avg+slope*(i-center)
    rms=sqrt(sum((y-fit(i))**2 for i,y in enumerate(window))/(m-2))
    ahead=[round(fit(m-1+i),3) for i in range(21)]
    hit=next((i for i,y in enumerate(ahead) if y>=limit),None)
    if ys[-1]>=limit:hit=0
    return dict(tail=tail,scenario=fault,samples=ys,limit=limit,predicted=ahead,
                slope=round(slope,4),residual=round(rms,3),window=m,crossing=hit,
                source='User series' if fault=='import' else 'Synthetic series')
