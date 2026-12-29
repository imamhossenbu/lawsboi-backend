"""glyphs of a PDF whose letters are not known: list with counts + a contact sheet of samples in context"""
import sys,pymupdf
from gr import doc
import glyph_names as G
from collections import defaultdict
def scan(slug):
    d,f=doc(slug); U=defaultdict(list); B=defaultdict(list)
    for p in d:
        for s in p.get_texttrace():
            n=G.base(s['font'])
            for u,g,(x,y),box in s['chars']:
                if g<0 or u==32: continue
                if n in f.files:
                    shapes=[ft.shape(g) for ft in f.files[n]]
                    if not any(k in G.SHAPES for k in shapes): U[(n,g,u,tuple(k for k in shapes if k))].append((p.number,x,y,s['size'],box))
                elif (u<32 or u==0xfffd or 0xe000<=u<0xf900 ) : B[(n,g,u)].append((p.number,x,y,s['size'],box))
    return d,U,B
def sheet(d,items,out,cols=6,w=170,h=34,dpi=130):
    o=pymupdf.open(); rows=(len(items)+cols-1)//cols; pg=o.new_page(width=cols*w,height=rows*(h+12))
    for i,(lab,(p,x,y,sz,box)) in enumerate(items):
        X=i%cols*w; Y=i//cols*(h+12); k=1.2
        r=pymupdf.Rect(x-w/2.4,y-22,x+w/2.4,y+10)&d[p].rect
        pg.show_pdf_page(pymupdf.Rect(X+2,Y+11,X+w-2,Y+11+h),d,p,clip=r)
        q=pymupdf.Rect(X+2,Y+11,X+w-2,Y+11+h); sc=min(q.width/r.width,q.height/r.height); ox=q.x0+(q.width-r.width*sc)/2; oy=q.y0+(q.height-r.height*sc)/2
        pg.draw_line((ox+(x-r.x0)*sc,oy+(y+4-r.y0)*sc),(ox+(max(box[2],x+3)-r.x0)*sc,oy+(y+4-r.y0)*sc),color=(1,0,0),width=1)
        pg.insert_text((X+3,Y+8),lab,fontsize=7,color=(0,0,1))
    pg.get_pixmap(dpi=dpi).save(out)
if __name__=='__main__':
    for s in sys.argv[1:]:
        d,U,B=scan(s); print('==',s,len(U),sum(map(len,U.values())),'bijoy',len(B),sum(map(len,B.values())))
        for k,v in sorted(U.items(),key=lambda z:-len(z[1]))[:70]: print(k[0],k[1],hex(k[2]),repr(chr(k[2])),k[3][:1],len(v),'p',v[0][0]+1)
        for k,v in sorted(B.items(),key=lambda z:-len(z[1]))[:30]: print('B',k[0],k[1],hex(k[2]),len(v),'p',v[0][0]+1)
