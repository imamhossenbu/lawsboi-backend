s=open('rt.py').read()
i=s.index("def rtab("); j=s.index("def flat(")
s=s[:i].replace(".replace('','•')",".replace('\\uf0b7','•')").replace(").replace('','•')",").replace('\\uf0b7','•')")+'''import rd
CUT=[]
_tt=rd.Pg.get_texttrace
def cuttrace(self):
    out=[]
    for s in _tt(self):
        if not CUT: out.append(s); continue
        cur=[]; last=None
        for c in s['chars']:
            x,y=c[2]
            if last is not None and c[1]>=0 and any(a<=y<=b+1 and last<X-0.5 and x>=X-1.5 for X,a,b in CUT):
                out.append({**s,'chars':cur}); cur=[]
            cur.append(c)
            if c[1]>=0: last=x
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
'''+s[j:]
open('rt.py','w').write(s)
