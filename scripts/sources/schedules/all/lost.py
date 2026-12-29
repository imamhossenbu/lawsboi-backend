import sys,re
from gr import *
import glyph_names as G
def tr(slug,p,pat,ctx=14):
    d,f=doc(slug); pg=d[p-1]
    for s in pg.get_texttrace():
        t=''.join(chr(c[0]) if c[0]>31 else '·' for c in s['chars'])
        if re.search(pat,t):
            n=G.base(s['font']); i=re.search(pat,t).start()
            print(p,n,s['type'],round(s['size'],1),t[:60])
            for u,g,(x,y),b in s['chars'][max(0,i-2):i+ctx]:
                print('   ',hex(u),repr(chr(u)),g,round(x,1),round(y,1),[G.SHAPES.get(ft.shape(g)) for ft in f.files.get(n,[])]); 
            return
tr('wildlife-conservation',int(sys.argv[1]) if len(sys.argv)>1 else 40,'াত',8)
