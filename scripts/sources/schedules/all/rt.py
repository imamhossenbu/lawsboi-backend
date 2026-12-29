"""ruled tables: rtab(slug,page) -> [(y0,y1,rows)] using the drawn cell borders; spans go to the cell that holds their start"""
import re,sys,pymupdf,eng,io,contextlib
from gr import doc,sp,fixt
KEEP=[0]
MARK=re.compile(r'(?:[•●]|\([ক-হ]\)|\([০-৯]{1,2}\)|\([a-hivx]{1,4}\)|[০-৯]{1,2}[।.] |\d{1,2}\. )')
def NTM(t):
    return ''.join(q if q[:1]=='\x02' else fixt(q) for q in re.split('(\x02\\d*\x03)',t))
def cell(S):
    if not S: return ''
    L=eng.mklines(S,11); o=''
    for l in L:
        t=(NTM(l['t']) if KEEP[0] else fixt(re.sub('\x02\\d*\x03','',l['t']))).strip()
        if not t: continue
        if o and MARK.match(t): o+='\n'+t
        else: o=eng.glue(o,t) if o else t
    return re.sub(r'[ \t]+',' ',o.replace('●','•').replace('\uf0b7','•')).strip()
import rd
CUT=[]
_tt=rd.Pg.get_texttrace
def cuttrace(self):
    out=[]
    for s in _tt(self):
        if not CUT: out.append(s); continue
        cur=[]; last=None; ly=0
        for c in s['chars']:
            x,y=c[2]
            if last is not None and c[1]>=0 and (abs(y-ly)>4 or x<last-.9*s['size'] or any(a<=y<=b+1 and last<X-0.5 and x>=X-1.5 for X,a,b in CUT)):
                out.append({**s,'chars':cur}); cur=[]
            sp_=c[0]==32 and c[1] in (-1,0,1,2,3)  # other glyphs marked U+0020 are conjuncts
            if sp_ and not cur: continue
            cur.append(c)
            if c[1]>=0 and not sp_: last=x; ly=y
        if cur: out.append({**s,'chars':cur})
    return out
rd.Pg.get_texttrace=cuttrace
def rtab(slug,p):
    d,f=doc(slug); pg=d[p-1]
    with contextlib.redirect_stdout(io.StringIO()): T=pg.find_tables().tables
    CUT[:]=sorted({(round(x,1),round(c[1],1),round(c[3],1)) for t in T for r in t.rows for c in r.cells if c for x in (c[0],c[2])})
    try: S=rd.spans(pg,f)
    finally: CUT[:]=[]
    out=[]
    used=set()
    for t in T:
        rows=[]
        for r in t.rows:
            row=[]
            for c in r.cells:
                if c is None: row.append(None); continue
                x0,y0,x1,y1=c; k=[i for i,s in enumerate(S) if i not in used and s[4].strip() and x0-3<=min(s[1]+3,(s[1]+s[2])/2)<x1 and y0-1<=s[0]-s[3]*.3<y1]; used|=set(k); row.append(cell([S[i] for i in k]))
            rows.append(row)
        out.append((t.bbox[1],t.bbox[3],rows))
    return out
def flat(s,p): return [[(c or '') for c in r] for t in rtab(s,p) for r in t[2]]
def flat1(s,p,i): return [[c or '' for c in r] for r in rtab(s,p)[i][2]]
if __name__=='__main__':
    for a in sys.argv[2:]:
        for y0,y1,R in rtab(sys.argv[1],int(a)):
            print('--p',a,round(y0),round(y1),len(R[0]),'cols')
            for r in R: print('  ',' ¦ '.join('·' if c is None else c.replace('\n','⏎') for c in r))
