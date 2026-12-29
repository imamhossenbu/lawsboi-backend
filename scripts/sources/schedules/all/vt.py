"""the VAT schedules: every page's tables with note marks kept, the lines outside them, and the notes at the foot"""
import re,sys,rt,eng,pickle
from gr import *
V='value-added-tax-and'
def notes(p):
    S=sp(V,p); out={}; cur=None
    m=[s for s in S if s[3]<=7.5 and re.fullmatch(r'\s*[\d০-৯]{1,2}\s*',s[5](s[4]) if s[5] else s[4]) and s[1]<150]
    d,f=doc(V); rules=[r['rect'].y0 for r in d[p-1].get_drawings() if 100<r['rect'].width<200 and r['rect'].height<2 and r['rect'].x0<150 and r['rect'].y0>200]
    first=[s[0] for s in m if s[1]<135 and any(abs(q[0]-s[0]-4)<3.5 and 8<q[3]<=10.6 and s[2]-3<q[1]<s[2]+25 for q in S) and s[0]>400]
    if not rules and not first: return 9e9,{}
    y0=min([max(rules)] if rules else [9e9]+[])
    y0=min(y0,min(first or [9e9])-7); L=[l for l in eng.mklines([s for s in S if s[0]>y0],10)]
    for l in L:
        t=rt.NTM(l['t']).strip(); k=re.match('\x02(\\d+)\x03\\s*(.*)',t)
        if k: cur=int(k[1]); out[cur]=k[2]
        elif cur: out[cur]+=' '+t
        else: print('??',p,t)
    return y0,{k:re.sub(r'\s+',' ',v).strip() for k,v in out.items()}
def page(p):
    y0,N=notes(p); eng.PG[0]=p; rt.KEEP[0]=1
    try: T=[t for t in rt.rtab(V,p)]
    finally: rt.KEEP[0]=0
    out=[]
    for l in eng.mklines([s for s in sp(V,p) if s[0]<y0-1 and not any(a-2<=s[0]<=b+1 for a,b,_ in T)],12): out.append((l['y'] if 'y' in l else l.get('y0'),'L',rt.NTM(l['t']).strip()))
    for a,b,r in T: out.append((a,'T',r))
    return sorted(out,key=lambda x:x[0]),N
if __name__=='__main__':
    a,b=int(sys.argv[1]),int(sys.argv[2]); pickle.dump({p:page(p) for p in range(a,b)},open(f'vt{a}.pkl','wb'))
