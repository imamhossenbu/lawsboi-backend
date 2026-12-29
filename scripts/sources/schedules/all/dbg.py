from rd import *
from bangla_fonts import in_order,REPH
print(repr(in_order('সম্পূণ'+REPH+' বধি')),repr(in_order('সম্পূণ'+' '+REPH+'বধি')))
import inspect,bangla_fonts
print(inspect.getsource(in_order)); print(inspect.getsource(bangla_fonts._order))
d=pymupdf.open(D+'pdf/952-0.pdf'); f=fonts_of(d)
for s in spans(d[0],f):
    if 330<s[0]<350: print(s)
for i,ps in (('957-0',(8,10,12)),('367-0',(7,8,9,10))):
    d=pymupdf.open(D+f'pdf/{i}.pdf'); f=fonts_of(d)
    for n in ps:
        print(i,n); seen=0
        for l in sorted(spans(d[n-1],f)):
            if l[0]<330: print('  ',[round(x) for x in l[:4]],(l[5](l[4]) if l[5] else l[4])[:50],l[6][-8:])
