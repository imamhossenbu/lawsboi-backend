import sys,pickle
from build import *
H={'1025-0':r'মোবাইল কোর্ট আইন, ২০০৯$','367-0':r'^\d+$','957-0':r'^[০-৯]+$','88-0':r'Limitation'}
C={'88-0':dict(ext=12,heads=[r'Description of (suit|appeal|application)']),'77-0':dict(al=True,heads=['Description of Inst',r'^\(1\) \(2\)']),'21-0':dict(al=True,heads=['Proper fees',r'^1 2 3$'])}
for i in (sys.argv[1:] if __name__=="__main__" else []):
    P=read(i,head=H.get(i)); c=dict(C.get(i,dict(heads=['ক্রমিক নং','^১ ২ ৩'])))
    its=items(P,**c); N={k:v for p in P for k,v in p['notes'].items()}
    pickle.dump((its,N),open(f'a-{i}.pkl','wb'))
    T='\n'.join(x['text'] if x['t']=='p' else '\n'.join(x['cells']) for x in its)
    m=re.findall('\x02(\\d+)\x03',T)
    print(i,len(its),'marks',len(m),'notes',len(N),'no note',[q for q in m if q not in N],'unused',[(q,N[q][:50]) for q in N if q not in m],'dup',[q for q,n in collections.Counter(m).items() if n>1])
