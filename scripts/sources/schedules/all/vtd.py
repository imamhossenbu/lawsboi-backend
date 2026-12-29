import pickle,sys,re,glob
A={}
for f in glob.glob('vt[0-9]*.pkl'): A.update(pickle.load(open(f,'rb')))
sh=lambda c:'·' if c is None else re.sub('\x02(\\d+)\x03',lambda m:'{%d}'%(int(m[1])%1000),c).replace('\n','⏎')
a,b=int(sys.argv[1]),int(sys.argv[2]); W=int(sys.argv[3]) if len(sys.argv)>3 else 200
for p in range(a,b):
    o,N=A[p]; print('--p',p)
    for y,k,v in o:
        if k=='L': print('  L',round(y),sh(v)[:W])
        else:
            for r in v: print('  T',' ¦ '.join(sh(c) for c in r)[:W])
    for k,v in N.items(): print('  N',k%1000,v[:W])
