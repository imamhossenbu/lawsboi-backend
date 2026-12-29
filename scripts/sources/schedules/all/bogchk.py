"""typed text against the PDF: coded words of the file and typed words must pair one to one, in order; then letter runs"""
import pymupdf,glob,re,unicodedata,functools,sys
from collections import defaultdict
d=pymupdf.open(glob.glob('../t261/pdf/bogura-univ*')[0]); N=lambda s:unicodedata.normalize('NFC',s)
G=[w for p in d for w in p.get_text().split()]
T=[w for l in open('bog.txt') for w in N(l.strip().lstrip('# ')).split()]
print(len(G),len(T))
# align with the words that occur once on both sides by neighbours: simple DP on length difference
import math
n,m=len(G),len(T); B=12+abs(n-m); INF=9e9
D={(0,0):(0,None)}
def cost(g,t): 
    dg=re.sub('[^()।,;:“”-]','',g); dt=re.sub('[^()।,;:“”-]','',t); return abs(len(g)-len(t))*.3+(0 if dg==dt else 2)
for i in range(n+1):
    for j in range(max(0,i-B),min(m,i+B)+1):
        if i==j==0: continue
        c=[]
        if (i-1,j-1) in D: c.append((D[i-1,j-1][0]+cost(G[i-1],T[j-1]),(1,1)))
        if (i-2,j-1) in D: c.append((D[i-2,j-1][0]+cost(G[i-2]+G[i-1],T[j-1])+1.5,(2,1)))
        if (i-1,j-2) in D: c.append((D[i-1,j-2][0]+cost(G[i-1],T[j-2]+T[j-1])+1.5,(1,2)))
        if c: D[i,j]=min(c)
i,j=n,m; pr=[]
while (i,j)!=(0,0):
    a,b=D[i,j][1]; pr.append((''.join(G[i-a:i]),''.join(T[j-b:j]),a,b,j)); i-=a; j-=b
pr.reverse(); print('split words',[(x[0],x[1]) for x in pr if x[2]!=x[3]])
a=defaultdict(set); b=defaultdict(set)
for g,t,*_ in pr: a[g].add(t); b[t].add(g)
print('code with two typings',{k:v for k,v in a.items() if len(v)>1}); print('typing with two codes',{k:v for k,v in b.items() if len(v)>1})
W=defaultdict(set)
for g,t,*_ in pr:
    for k in set(g): W[k].add(t)
print('codes',len(W))
for k,v in sorted(W.items(),key=lambda x:len(x[1])):
    c=functools.reduce(lambda x,y:x&y,[set(t) for t in v]); print(k,''.join(sorted(c)) if len(v)>3 else '~',end='  ' if c and len(v)>3 else ' '+' '.join(list(v)[:4])+'\n')
