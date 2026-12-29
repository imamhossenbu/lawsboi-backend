from s1 import *
from hand import *
from blanks import blanks,BL
g=['public-demands-recovery-act-1913','dhaka-university-order-1973']
for s in g: prep(s)
s=g[0]; b=LAWS[s][1][2][2]
print(blanks(b,s,range(40,57)))
pickle.dump((g,LAWS),open(T+'v7.pkl','wb'))
