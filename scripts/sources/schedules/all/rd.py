import sys,re,json,os
SRC='/Volumes/ADATA SE880/Projects/Personal/law/lawsboi-api/scripts/sources'
sys.path.insert(0,SRC)
import pymupdf
from pdf_lines import once,Fonts
from bangla_fonts import in_order,keyboard_of
import glyph_names as G
D=os.path.dirname(os.path.abspath(__file__))+'/'
def known():
    p=D+'words.json'
    return frozenset(json.load(open(p))) if os.path.exists(p) else frozenset()
K=known()
_p=json.load(open(D+'punct.json')) if os.path.exists(D+'punct.json') else {}
for _k,_v in _p.items(): G.SHAPES.setdefault(_k,_v)  # punctuation some PDFs mark as a blank
MISS={}
def fonts_of(doc):
    texts={}
    for page in doc:
        for b in page.get_text('dict')['blocks']:
            for l in b.get('lines',[]):
                for s in l['spans']: texts.setdefault(s['font'],[]).append(s['text'])
    conv={f:keyboard_of(' '.join(t),f,K) for f,t in texts.items()}
    conv={f:k for f,k in conv.items() if k}
    from bangla_fonts import bijoy
    conv|={f:bijoy for f in texts if re.search(r'Sutonny|Sulekha|Arhialkhan|MJ\b',f)}
    files={}
    for _,name,_,font in G.bangla_fonts_of(doc):
        n=G.base(name)
        if n in conv or 'glyf' not in font.t: continue
        if re.search('nikosh|vrinda|shonar|nirmala|bensen|kokila|solaiman|siyam|kalpurush',n,re.I): files.setdefault(n,[]).append(font)
    return Fonts(conv|{n:in_order for n in files},files)
class Near(set):
    def __contains__(self,k):
        g,x,y=k; return any((g,x+i,y+j) in self.d for i in(-1,0,1) for j in(-1,0,1))
    def __init__(self): self.d=set()
    def add(self,k): self.d.add(k)
_mend=G.mend
class Pg:
    def __init__(self,p): self.p=p
    def get_texttrace(self):
        t=self.p.get_texttrace(); k=lambda s:(s['chars'][0][1],round(s['chars'][0][2][0]),round(s['chars'][0][2][1]))
        f={k(s) for s in t if s['type']==0 and s['chars']}
        return [s for s in t if s['chars'] and not(s['type']==1 and k(s) in f)]
def mend(p,*a):
    a=(Pg(p),*a)
    G.set=lambda *x:Near()
    try: return _mend(*a)
    finally: del G.set
import pdf_lines; pdf_lines.mend=mend
def raw(t,k):
    if getattr(k,'__name__','')!='bijoy': return t.replace(':\ufffd',': ')
    t=t.replace('\ufffd','\xf8').replace('\u2025','\u2039').replace('\u2014M','\xb6')
    t=t.replace('\u2024','\u0160'); t=re.sub('(?<=[A-Za-z])\xd0(?=[A-Za-z])','\xdb',t)
    t=re.sub('(?<=[\u0161\xaf])Z\xa5','\xcd',t); t=re.sub('(?<=w)\xd0(?=\u2021?[A-Za-z])','\xdb',t); t=re.sub('(?<=v[\u2021\u2020])\xd0|(?<=gjKz)\xd0|(?<=g)\xd0(?=jx)','\xca',t)
    return t
def spans(page,fonts):
    out=[]
    strokes=[(c['chars'][0][2][1],c['chars'][0][2][0]) for c in page.get_texttrace() if c['type']==1 and c['chars'] and chr(max(32,c['chars'][0][0])).strip()]
    for b in once(page,fonts.files):
        for l in b.get('lines',[]):
            if abs(l['dir'][0])<0.99: continue
            for s in l['spans']:
                k_=fonts.get(s['font'])or fonts.get(G.base(s['font'])); tx=raw(s['text'],k_)
                if tx: out.append((s['origin'][1],s['bbox'][0],s['bbox'][2],s['size'],tx,fonts.get(s['font'])or fonts.get(G.base(s['font'])),s['font']+(',Bold' if any(abs(y-s['origin'][1])<1.5 and s['bbox'][0]-2<=x<=s['bbox'][2]+1 for y,x in strokes) else '')))
    return out
def lines(sp):
    """spans to lines [(y,x0,x1,size,text,bold)]"""
    rows=[]
    for s in sorted(sp,key=lambda s:(s[0],s[1])):
        if rows and abs(rows[-1][0]-s[0])<=max(2.5,.35*min(s[3],rows[-1][1])): rows[-1][2].append(s); rows[-1][1]=max(rows[-1][1],s[3])
        else: rows.append([s[0],s[3],[s]])
    out=[]
    for y,size,ss in rows:
        ss.sort(key=lambda s:s[1]); runs=[];end=None
        for _,x0,x1,sz,t,k,f in ss:
            if end is not None and x0-end>.12*sz and runs and not runs[-1][1].endswith(' ') and not t.startswith(' '): runs[-1][1]+=' '
            if sz<size*.75 and re.fullmatch(r'\s*[\d০-৯]{1,2}\s*',t) and len(ss)>1: t=''  # note marks
            if runs and runs[-1][0] is k: runs[-1][1]+=t
            else: runs.append([k,t])
            end=max(x1,end or x1)
        t=re.sub(r'\s+',' ',''.join(k(t) if k else t for k,t in runs).replace('\u00a0',' ')).strip()
        if t: out.append((y,ss[0][1],max(s[2] for s in ss),size,t,all('Bold' in s[6] for s in ss)))
    return out
if __name__=='__main__':
    i,a,b=sys.argv[1],int(sys.argv[2]),int(sys.argv[3])
    d=pymupdf.open(D+f'pdf/{i}.pdf'); f=fonts_of(d)
    print({k:v.__name__ for k,v in f.items()})
    for n in range(a-1,b):
        print('--- p',n+1)
        for l in lines(spans(d[n],f)): print(round(l[1]),'B' if l[5] else ' ',l[4])
