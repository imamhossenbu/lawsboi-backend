"""drawn runs that jump back to the left inside one line: their letters come out in the wrong order"""
import sys,glob,os
from gr import *
import glyph_names as G
k,n=int(sys.argv[1]),int(sys.argv[2])
for a in sorted(glob.glob(T+'pdf/*~0.pdf'),key=os.path.getsize)[k::n]:
    s=a.split('/')[-1][:-6]
    try: d,f=doc(s)
    except Exception as e: print('ERR',s,e); continue
    hit=[]
    for p in d:
        for q in p.get_texttrace():
            if G.base(q['font']) not in f.files or abs(q['dir'][0])<.99: continue
            lx=None
            for u,g,(x,y),b in q['chars']:
                if g<0: continue
                if lx is not None and x<lx-.9*q['size'] and abs(y-ly)<3: hit.append((p.number+1,round(x),round(y))); 
                lx,ly=x,y
    if hit: print('BACK',s,len(hit),hit[:14])
