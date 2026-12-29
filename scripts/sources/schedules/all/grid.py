import pymupdf,sys
s=pymupdf.open('pdf/788-0.pdf'); d=pymupdf.open(); ps=list(map(int,sys.argv[2:]))
c=pymupdf.Rect(140,95,720,480); cols=2; rows=-(-len(ps)//cols)
P=d.new_page(width=c.width*cols,height=c.height*rows)
for k,n in enumerate(ps):
    x,y=(k%cols)*c.width,(k//cols)*c.height
    P.show_pdf_page(pymupdf.Rect(x,y,x+c.width,y+c.height),s,n-1,clip=c); P.insert_text((x+5,y+12),str(n),color=(1,0,0))
P.get_pixmap(dpi=95).save(sys.argv[1])
