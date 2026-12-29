from eng import *
d=pymupdf.open('pdf/788-0.pdf'); f=fonts_of(d)
for n in list(range(25,34))+list(range(50,58))+list(range(60,71))+[88,89,90,91,95,113,114,115,116,117,122]:
    p=d[n-1]; h,v=rules(p)
    sp=[s for s in spans(p,f) if s[4].strip() and s[0]>125]
    L=min(s[1] for s in sp);R=max(s[2] for s in sp)
    g=[]
    for x in range(int(L+(R-L)*.35),int(R-15),2):
        k=sum(1 for s in sp if s[1]<x-1 and s[2]>x+1); g.append((k,x))
    m=min(g)[0]; best=[x for k,x in g if k==m]
    print(n,'L',round(L),'R',round(R),'h',sorted({(round(y),round(a),round(b)) for y,a,b in h})[:7],'gap',m,best[0],best[-1],len(best))
