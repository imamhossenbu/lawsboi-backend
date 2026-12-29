"""every footnote of the CrPC schedules, by page*1000+number"""
import pickle,re
from build import *
P=read('75-0',head=r'Criminal Procedure|\[?1898')
its=pickle.load(open('75.pkl','rb')); Z=re.compile('\x02(\\d+)\x03')
N={}; star={}
for p in P:
    d={k:v for k,v in p['notes'].items()}; n=p['page']
    if n==80: d={'?':' '.join(Z.sub(lambda m:' '+str(int(m[1])%1000)+' ',x['text']) for x in its[340:342])}
    t=[(0,d.pop('?').strip())] if '?' in d else []
    t+=[(int(k)%1000,v) for k,v in sorted(d.items(),key=lambda q:int(q[0]))]
    r={}
    for k,v in t:
        parts=[(k,v)]
        while 1:
            k0,v0=parts[-1]; m=next((m for m in re.finditer(r'(?:^|\s)(\d)\s+(?=[A-Z"“„])',v0) if int(m[1])==k0+1 and (m.start()==0 or v0[:m.start()].rstrip()[-1] in '.)]"”')),None)
            if not m: break
            parts[-1]=(k0,v0[:m.start()].strip()); parts.append((k0+1,v0[m.end():].strip()))
        for a,b in parts:
            if a==0:
                if b.strip(): print('left',n,b[:200])
                continue
            if a in r: print('DUP',n,a,b[:80])
            r[a]=b
    for a,b in r.items():
        m=re.search(r'\s[*∗\uf0ab★✶]\s*(The words .*)$',b)
        if m: star[n]=m[1]; b=b[:m.start()]
        N[str(n*1000+a)]=re.sub(r'\s+',' ',b.replace('„"','"')).strip()
pickle.dump(N,open('n75.pkl','wb'))
if __name__=='__main__':
    used=set()
    F,_=pickle.load(open('75f.pkl','rb'))
    for x in [y for i,y in enumerate(its[:617]) if i not in(340,341)]+F:
        t=x['text'] if x['t']=='p' else ' '.join(x['cells'])
        for m in Z.findall(t):
            used.add(m)
            if m not in N: print('no',x['page'],m,t[:100])
    print(len(N),'unused',[(k,N[k][:100]) for k in N if k not in used])
    print('odd',[(k,v[:70],v[-60:]) for k,v in N.items() if len(v)>420 or not re.search(r'[.)\]]$',v) or re.search(r'\s\d\s+The',v)])
    print(star)
