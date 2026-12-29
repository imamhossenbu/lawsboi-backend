import g2,build,p2,re,sys,json,concurrent.futures as F
from todo import *
def sc(i):
    r=[i[:40]]
    for m in ('size','col'):
        pg,log=g2.read2(i,m); its=build.items(pg); pre,se=g2.split(its); al=[y for s in se for y in s[1]]
        bad=sum(1 for q,y in zip(al,al[1:]) if q['t']==y['t']=='p' and not q['cen'] and y.get('side') and not re.search(r'[।.;:,\-–—\])”]\s*$',q['text'])and len(q['text'])>40)
        r+=[m,len(p2.seqgaps(al)),bad,'side',sum(q[0]=='side' for q in log),[q[2][:25] for q in log if q[0]=='side'][:4]]
    return r
if __name__=='__main__':
    L=[r[0]+'~0' for r in todo() if r[1]<60 and not any(a.startswith('rows') for a in r[2])]
    with F.ProcessPoolExecutor(6) as e:
        for r in e.map(sc,L):
            if r[5]!=r[11] : print(*r)
