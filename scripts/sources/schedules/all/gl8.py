import re,pickle,collections,sys
from s1 import *
T='../t261/'; src=open('b2run.py').read(); i=src.index('VOC='); j=src.index('    return t',i); exec(src[i:j]+'    return t\n')
g,L=pickle.load(open(T+'batch8.pkl','rb')); n=0
for s in g:
    for x in L[s][1]:
        for y in x[2]:
            for c in y.get('cells') or [y['text']]:
                if glue(c)!=c and n<40: n+=1; print(s[:9],x[0],repr(c[:80]),'->',repr(glue(c)[:80]))
print('joins',n)
