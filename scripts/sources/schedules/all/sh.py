"""sh.py out.png dpi slug:page ... : several pages side by side"""
import pymupdf,sys,glob
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
o,dpi=sys.argv[1],int(sys.argv[2]); L=[]
for a in sys.argv[3:]:
    s,p=a.split(':'); L.append((pymupdf.open(sorted(glob.glob(T+f'pdf/{s}*~0.pdf'))[0]),int(p)-1))
R=[d[p].rect for d,p in L]; out=pymupdf.open(); pg=out.new_page(width=sum(r.width for r in R),height=max(r.height for r in R)); x=0
for (d,p),r in zip(L,R): pg.show_pdf_page(pymupdf.Rect(x,0,x+r.width,r.height),d,p); x+=r.width
pg.get_pixmap(dpi=dpi).save(o)
