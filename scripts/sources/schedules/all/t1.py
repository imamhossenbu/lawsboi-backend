import sys
from build import *
which=sys.argv[1]
C={'88-0':dict(head=r'Limitation',ext=12,heads=[r'Description of (suit|appeal|application)']),
'77-0':dict(al=True,heads=['Description of Inst',r'^\(1\) \(2\)']),
'21-0':dict(al=True,heads=['Proper fees',r'^1 2 3$']),
'952-0':dict(heads=['ক্রমিক','^১ ২ ৩']),
'75-0':dict(head=r'Criminal Procedure|\[?1898',heads=[r'^Section\.? Offence',r'^[. ]*1 2 3 4|5 6 +8'],split=3)}
c=C.get(which,{})
its=items(read(which,head=c.get('head')),heads=c.get('heads',()),**{k:v for k,v in c.items() if k in('split','al','ext')})
a=int(sys.argv[2]) if len(sys.argv)>2 else 0; b=int(sys.argv[3]) if len(sys.argv)>3 else None
print(len(its)); show(its,a,b)
