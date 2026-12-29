"""position based tables: lines(slug,page) shows words with x; grid(...) cuts by given column edges"""
import pymupdf,glob,re,sys
import rd,eng
from s1 import fixt,T
_c={}
def doc(slug):
    if slug not in _c:
        d=pymupdf.open(sorted(glob.glob(T+f'pdf/{slug}*~0.pdf'))[0]); _c[slug]=(d,rd.fonts_of(d))
    return _c[slug]
def sp(slug,p,y0=0,y1=9e9):
    d,f=doc(slug); eng.PG[0]=p
    return [s for s in rd.spans(d[p-1],f) if y0<=s[0]<=y1 and s[4].strip()]
def words(S,gap=7):
    """rows [(y,[(x0,x1,text)])]"""
    out=[]
    for l in sorted(S,key=lambda s:(s[0],s[1])):
        if out and abs(out[-1][0]-l[0])<=3: out[-1][1].append(l)
        else: out.append([l[0],[l]])
    R=[]
    for y,ss in out:
        ss.sort(key=lambda s:s[1]); g=[]
        for s in ss:
            if g and s[1]-g[-1][-1][2]<gap: g[-1].append(s)
            else: g.append([s])
        R.append((y,[(round(a[0][1]),round(a[-1][2]),fixt(' '.join(l['t'] for l in eng.mklines(a,11)).strip())) for a in g]))
    return R
def show(slug,p,y0=0,y1=9e9,gap=7,w=26):
    for y,r in words(sp(slug,p,y0,y1),gap): print(p,round(y),' '.join(f'[{a}-{b}]{t[:w]}' for a,b,t in r))
def grid(slug,p,xs,y0,y1,start=0,pat=r'\S',up=4,heads=None,join=' '):
    """xs: left edges of the columns. a row starts at each line of column `start` matching pat. -> list of cell lists"""
    S=sp(slug,p,y0,y1); C=[[] for _ in xs]
    for s in S:
        m=s[1]+2; k=max([i for i,x in enumerate(xs) if x<=m] or [0]); C[k].append(s)
    L=[]
    for c in C: L.append([(l['y'],fixt(re.sub('\x02\\d+\x03','',l['t'])).strip()) for l in eng.mklines(c,11)] if c else [])
    st=[y for y,t in L[start] if re.search(pat,t)]
    if heads: st=sorted(st+[y for c in L for y,t in c if re.search(heads,t)])
    if not st:
        if not any(L): return []
        st=[-1]
    rows=[['']*len(xs) for _ in st]; pre=['']*len(xs)
    for k,c in enumerate(L):
        for y,t in c:
            i=max([n for n,q in enumerate(st) if q-up<=y] or [-1]); r=rows[i] if i>=0 else pre
            r[k]=(eng.glue(r[k],t) if r[k] else t)
    return ([pre] if any(pre) else [])+rows
if __name__=='__main__':
    for a in sys.argv[2:]: show(sys.argv[1],int(a))
