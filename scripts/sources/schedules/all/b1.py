from eng import *
d=pymupdf.open('pdf/75-0.pdf'); f=fonts_of(d)
for n in (127,128):
    for s in sorted(spans(d[n-1],f),key=lambda s:(round(s[0]),s[1]))[:45]: print(n,round(s[0]),round(s[1]),round(s[2]),round(s[3],1),repr(s[4]),s[6][-12:])
