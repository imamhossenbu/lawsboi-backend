import pickle,glob,re
A={}
for f in glob.glob('vt[0-9]*.pkl'): A.update(pickle.load(open(f,'rb')))
for p in sorted(A):
    o,N=A[p]; seen=[int(x) for y,k,v in o for c in ([v] if k=='L' else [c for r in v for c in r if c]) for x in re.findall('\x02(\\d+)\x03',c)]
    if sorted(set(seen))!=sorted(N): print(p,'marks',[x%1000 for x in seen],'notes',[x%1000 for x in N])
al=[k%1000 for p in sorted(A) for k in A[p][1]]; print(len(al),al==list(range(1,len(al)+1)),al[-3:])
