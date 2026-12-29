from amd import *
import rt
s='bangladesh-laws-revision-and-declaration-act-1973'
XS=[100,152,203,270]
def page(p,y0,y1,xs=XS,shift=0):
    full=words(sp(s,p,y0,y1)); seen=set(); fy=9e9; ly=None
    for y,r in full:
        t=' '.join(c for *_,c in r); m=NT.match(t)
        if m and (m[1] in seen or r[0][0]<135 and y>560 and len(t)>30): fy=y-3; fy=ly-1 if ly is not None and y-ly<6 else fy; break
        seen|=set(NT.findall(t)); ly=y if m and m.end()==len(t.strip()) else None
    rt.CUT[:]=[(x+3,0,9999) for x in xs[1:]]
    try: S=sp(s,p,y0,min(y1,fy))
    finally: rt.CUT[:]=[]
    L={}
    for k,x in enumerate(xs):
        hi=xs[k+1] if k+1<len(xs) else 9e9
        for y,r in words([q for q in S if (x<=q[1]+2<hi or (k==0 and q[1]+2<x))]):
            ky=next((z for z in L if abs(z-y)<=3),None)
            if ky is None: L[y]=[]; ky=y
            L[ky]+=r
    return [(y,sorted(L[y])) for y in sorted(L)]+[(y,r) for y,r in full if y>=fy]
def rv(notes):
    pg=[(page(p,560 if p==18 else 128,720),XS) for p in range(18,339)]
    return build(pg,notes,para=15)
if __name__=='__main__':
    import pickle
    N={}; o=rv(N); pickle.dump((o,N),open('rev.pkl','wb')); print(len(o),sum(len(x[3]) for x in o),'notes',N)
    for y,n,t,a in o:
        if len(sys.argv)>1 or not re.match(r'^((E|\. ?)*[IVXLC1]+|(Bengal|E\. ?[BP]\.) (Act|Ord\.),? [IVXLC1]+\.?)$',n) or not re.match(r'^(The|Factories).*(18|19)\d\d\.?$',t): print(y,n,'|',t,'|',len(a))
