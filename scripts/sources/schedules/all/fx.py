from eng import *
d=pymupdf.open('pdf/788-0.pdf'); f=fonts_of(d)
for n in range(25,34):
    s=[s for s in spans(d[n-1],f) if s[4].strip() and re.search('[০-৯.]',s[4]) and s[1]>340 and s[0]>126]
    print(n,[(round(q[0]),round(q[1]),q[4].strip()[:14],q[6][-6:]) for q in s][:14])
print([(round(q[0]),round(q[1]),q[4][:20],q[6]) for q in spans(d[25],f) if q[0]<135])
