import sys
from gr import *
a,b=int(sys.argv[1]),int(sys.argv[2]); s='bangladesh-laws-rev'
for p in range(a,b):
    W=[(y,[c for c in r if c[0]>=268]) for y,r in words(sp(s,p,128,700))]; run=[]
    def flush():
        if len(run)>=2: print('--p',p); [print('  ',round(y),' ¦ '.join(f'{x0}:{t}' for x0,_,t in r)) for y,r in run]
        run.clear()
    prev=None
    for y,r in W:
        g=[(u[1],v[0]) for u,v in zip(r,r[1:]) if v[0]-u[1]>=12]
        if g and len(r)<=4 and (prev is None or any(max(x,z)+6<min(w,q) for x,w in g for z,q in prev)): run.append((y,r)); prev=g
        else:
            flush(); prev=g if g and len(r)<=4 else None
            if prev: run.append((y,r))
    flush()
