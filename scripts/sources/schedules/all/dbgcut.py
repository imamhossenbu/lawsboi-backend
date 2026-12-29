import pymupdf,rt,rd,re,io,contextlib
from gr import doc
import glyph_names as G
for s,p,yy in (('jatiya-sangsad-reserved',None,'ঘনা'),('value-added-tax-and',45,'রক')):
    d,f=doc(s)
    for q in ([p] if p else range(1,20)):
        S0=rd.spans(d[q-1],f)
        if not p and not any('ঘনা' in (x[4] if not x[5] else x[5](x[4])) for x in S0): continue
        with contextlib.redirect_stdout(io.StringIO()): T=d[q-1].find_tables().tables
        rt.CUT[:]=sorted({(round(x,1),round(c[1],1),round(c[3],1)) for t in T for r in t.rows for c in r.cells if c for x in (c[0],c[2])})
        S1=rd.spans(d[q-1],f); rt.CUT[:]=[]
        for S in (S0,S1):
            hit=[x for x in S if yy in (x[5](x[4]) if x[5] else x[4])][:1]
            for h in hit:
                print(q,[ (round(x[1]),round(x[2]),x[4],x[5].__name__ if x[5] else None,x[6]) for x in S if abs(x[0]-h[0])<4])
        t=d[q-1].get_texttrace(); 
        for x in t:
            tt=''.join(chr(c[0]) for c in x['chars'])
            if hit and abs(x['chars'][0][2][1]-hit[0][0])<3: print('  tr',x['font'],x['type'],repr(tt[:30]),[(c[1],round(c[2][0])) for c in x['chars']][:12])
        break
