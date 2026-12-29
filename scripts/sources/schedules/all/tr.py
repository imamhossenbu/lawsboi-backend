from rd import *
d=pymupdf.open(D+'pdf/952-0.pdf'); f=fonts_of(d)
for s in d[0].get_texttrace():
    y=s['chars'][0][2][1]
    if 150<y<200 and 'ikosh' in s['font']:
        n=G.base(s['font'])
        def sh(g): return next((G.SHAPES[k] for k in (q.shape(g) for q in f.files[n]) if k in G.SHAPES),None)
        print(round(y,1),s['type'],s['size'],s['font'][-14:],s.get('linewidth'),[(chr(c[0]) if c[0]>0 else c[0],c[1],round(c[2][0],1),sh(c[1])) for c in s['chars']][:30])
