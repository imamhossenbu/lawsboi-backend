import sys,difflib
from s1 import *
g,L=pickle.load(open(T+'batch1.pkl','rb')); n=0
for s in g:
    prep(s); a=['%s|%s'%(b.get('mark',''),b['text']) for x in L[s][1] for b in x[2]]; b=['%s|%s'%(q.get('mark',''),q['text']) for x in LAWS[s][1] for q in x[2]]
    d=[l for l in difflib.unified_diff(a,b,lineterm='',n=0) if l[0] in '+-' and l[:3] not in('---','+++')]
    if d: n+=1; print('==',s[:40],len(d)); [print('  ',l[:150]) for l in d[:4]]
print('changed',n,'of',len(g))
