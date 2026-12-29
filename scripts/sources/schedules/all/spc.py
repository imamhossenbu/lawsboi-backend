"""PDFs where a drawn glyph is marked U+0020: which glyphs the reader would take for blanks"""
import sys,glob,json,os
from gr import *
import glyph_names as G
from collections import Counter
k,n=int(sys.argv[1]),int(sys.argv[2])
F=sorted(glob.glob(T+'pdf/*~0.pdf'),key=os.path.getsize)[k::n]
P_={}
for a in F:
    s=a.split('/')[-1][:-6]
    try: d,f=doc(s)
    except Exception as e: print('ERR',s,e); continue
    c=Counter(); ex={}
    for p in d:
        for sp_ in p.get_texttrace():
            nm=G.base(sp_['font'])
            for u,g,(x,y),b in sp_['chars']:
                if g<4: continue
                if nm in f.files:
                    sh=[ft.shape(g) for ft in f.files[nm]]; sh=[q for q in sh if q]
                    if u!=32 and sh and not any(q in G.SHAPES for q in sh) and not(0x980<=u<0xa00) and u>32 and u<0xe000: P_[sh[0]]=chr(u)
                    if u==32 and sh and not any(q in G.SHAPES for q in sh): c[(nm,g,sh[0])]+=1; ex.setdefault((nm,g,sh[0]),(p.number+1,round(x),round(y)))
                elif u==32: c[(nm,g,'NOFILE')]+=1; ex.setdefault((nm,g,'NOFILE'),(p.number+1,round(x),round(y)))
    if c: print('SPC',s,sum(c.values()),[(q,m,ex[q]) for q,m in c.most_common(12)])
    del d
json.dump(P_,open(f'punct{k}.json','w'))
