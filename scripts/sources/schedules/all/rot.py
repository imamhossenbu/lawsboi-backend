"""rotated pages: the same (y,x0,x1,size,text,conv,font) spans, as if the page were turned upright"""
import rd,glyph_names as G
from gr import doc,words,fixt
def rsp(slug,p):
    d,f=doc(slug); pg=d[p-1]; H=pg.rect.height; o=[]
    for b in rd.once(pg,f.files):
        for l in b.get('lines',[]):
            if abs(l['dir'][0])>.3 or l['dir'][1]>0: continue
            for s in l['spans']:
                k=f.get(s['font'])or f.get(G.base(s['font'])); t=rd.raw(s['text'],k)
                if t.strip(): o.append((s['origin'][0],H-s['bbox'][3],H-s['bbox'][1],s['size'],t,k,s['font']))
    return o
if __name__=='__main__':
    import sys
    for p in sys.argv[2:]:
        print('--p',p)
        for y,r in words(rsp(sys.argv[1],int(p))): print(round(y),' '.join(f'[{round(a)}-{round(b)}]{fixt(t)}' for a,b,t in r))
