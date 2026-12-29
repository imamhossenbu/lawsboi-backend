import pymupdf,sys
i,name,w,dpi=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]); ps=[int(x) for x in sys.argv[5:]]
s=pymupdf.open(f'pdf/{i}.pdf'); d=pymupdf.open(); W=[]
clip=pymupdf.Rect(110,95,505,725) if w==1 else pymupdf.Rect(60,60,540,760) if w==2 else None
P=d.new_page(width=10,height=10)
r=clip or s[ps[0]-1].rect
P.set_mediabox(pymupdf.Rect(0,0,r.width*len(ps),r.height))
for k,n in enumerate(ps): P.show_pdf_page(pymupdf.Rect(k*r.width,0,(k+1)*r.width,r.height),s,n-1,clip=clip)
P.get_pixmap(dpi=dpi).save(name)
