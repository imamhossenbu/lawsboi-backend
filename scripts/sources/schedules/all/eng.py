"""PDF -> items: {'t':'p',text,bold,center,x0,first} or {'t':'r',cells}, with note marks as \x02n\x03."""
from rd import *
import statistics,collections
W={w.strip().lower() for w in open('/usr/share/dict/words')}
VOC=collections.Counter()
def isw(w):
    w=w.lower().strip('.,;:()[]“”"‘’\'')
    return bool(w) and (VOC[w]>2 or w in W or (w.endswith('s') and w[:-1] in W) or (w.endswith('ed') and (w[:-2] in W or w[:-1] in W)) or (w.endswith('ing') and (w[:-3] in W or w[:-3]+'e' in W)))
def strong(w): 
    w=w.lower(); return w in W or VOC[w]>=8
KEEPH=set('sub non co re step super self ex vice anti inter semi by well pre post un over under on off half all cross'.split())
def heal(t):
    def f(m):
        a,b=m[1],m[2]
        return a+b if len(b)>1 and strong(a+b) and (not strong(b) and b not in W or not strong(a)) else m[0]
    t=re.sub(r'\b([A-Za-z]{2,}) ([a-z]{2,})\b',f,t); t=re.sub(r'\b([A-Za-z]{2,}) ([a-z]{2,})\b',f,t)
    return re.sub(r'\b([A-Za-z]{2,})-([a-z]{2,})\b',lambda m: m[1]+m[2] if m[1].lower() not in KEEPH and strong(m[1]+m[2]) and not(m[1].lower() in W and m[2] in W and len(m[1])>3 and len(m[2])>3) else m[0],t)
def glue(a,b):
    if not a: return b
    if not b: return a
    m=re.search(r'([A-Za-z]+)\s?[-‐]$',a); n=re.match(r'[A-Za-z]+',b)
    if m and n and n[0][0].islower():
        j=m[1]+n[0]
        if isw(j) and m[1].lower() not in('sub','non','ex','self','vice','well','by','co') : return re.sub(r'\s?[-‐]$','',a)+b
        return a+b
    if re.search(r'[\u0980-\u09ff][-‐]$',a) and re.match(r'[\u0980-\u09ff]',b): return a+b
    m=re.search(r'([A-Za-z]+)$',a)
    if m and n and n[0][0].islower() and not(isw(m[1]) and isw(n[0])) and isw(m[1]+n[0]): return a+b
    return a+' '+b
def rules(p):
    h=[];v=[]
    for g in p.get_drawings():
        for it in g['items']:
            if it[0]=='re': b=it[1]
            elif it[0]=='l': b=pymupdf.Rect(min(it[1].x,it[2].x),min(it[1].y,it[2].y),max(it[1].x,it[2].x),max(it[1].y,it[2].y))
            else: continue
            if b.width>15 and b.height<2.5: h.append((b.y0,b.x0,b.x1))
            elif b.height>5 and b.width<2.5: v.append((b.x0,b.y0,b.y1))
    return h,v
from bangla_fonts import REPH
RSIGN=re.compile('^['+REPH+'ু-ৄাী]')
PUA=str.maketrans({0xf02d:'−',0xf0be:'—',0xf02a:'*',0xf0ac:'*',0xf020:' ',0xf0b7:'•',0xf0b0:'°',0xf8e7:'—',0xf0b4:'×',0xf0a2:'′',0xf0b2:'″'})
PG=[0]
def mklines(sp,base,pg=None):
    if pg is not None: PG[0]=pg
    sp=[(*s[:4],s[4].translate(PUA),*s[5:]) for s in sp]
    """lines with superscript marks placed in their line"""
    blank=[s for s in sp if not s[4].strip()]; sp=[s for s in sp if s[4].strip()]
    small=[s for s in sp if s[3]<=.8*base and re.fullmatch(r'[\s\d০-৯]+',(s[5](s[4]) if s[5] else s[4]))]
    ls=[]
    main=[s for s in sp if s not in small]
    rows=[]
    for s in sorted(main,key=lambda s:(s[0],s[1])):
        if rows and abs(rows[-1][0]-s[0])<=max(2.5,.35*min(s[3],rows[-1][1])): rows[-1][2].append(s); rows[-1][1]=max(rows[-1][1],s[3])
        else: rows.append([s[0],s[3],[s]])
    for s in small:
        c=[r for r in rows if -2<r[0]-s[0]<.75*base]
        t=(s[5](s[4]) if s[5] else s[4]).strip().translate(str.maketrans('০১২৩৪৫৬৭৮৯','0123456789'))
        if c:
            r=min(c,key=lambda r:abs(r[0]-s[0]-4))
            r[2].append((r[0],s[1],s[2],s[3],''.join('\x02%d\x03'%(PG[0]*1000+int(q)) for q in t.split()),None,s[6]))
        else: rows.append([s[0],base,[(s[0],s[1],s[2],base,'\x02%d\x03'%(PG[0]*1000+int(t.split()[0])),None,s[6])]])
    rows.sort(key=lambda r:r[0])
    for s in blank:
        c=[r for r in rows if abs(r[0]-s[0])<1.5 and min(q[1] for q in r[2])<s[1]<max(q[1] for q in r[2])]
        if c: c[0][2].append(s)
    for y,size,ss in rows:
        # a mark drawn over the start of a span sits before it
        ss.sort(key=lambda s:(s[1]-(1.5 if s[4][0]=='\x02' else 0))); runs=[];end=None
        for _,x0,x1,sz,t,k,f in ss:
            if not t.strip():
                if runs and not runs[-1][1].endswith(' ') and end is not None and x0>=end-1.5*sz*.3: runs[-1][1]+=' '
                continue
            if t[0]=='\x02':
                # inside a longer span: put it where it falls
                if runs and end and x0<end-3:
                    q=runs[-1]; a,b,tx=q[2],q[3],q[1]; fr=max(0,min(1,(x0-a)/(b-a))); at=round(fr*len(tx)); 
                    sp_=[m.start() for m in re.finditer(r'(?<=\s)\S|\[',tx)]or[at]; at=min(sp_,key=lambda i:abs(i-at)); q[1]=tx[:at]+('' if k is q[0] else '')+t+tx[at:]; continue
                runs.append([None,t,x0,x1]); end=max(x1,end or x1); continue
            if end is not None and x0-end>.12*sz and runs and not runs[-1][1].endswith(' ') and not t.startswith(' '): runs[-1][1]+=' '
            if runs and runs[-1][0] is k and k and RSIGN.match(t) and runs[-1][1].endswith(' '): runs[-1][1]=runs[-1][1].rstrip()+t[0]+' '+t[1:]; runs[-1][3]=x1
            elif runs and runs[-1][0] is k: runs[-1][1]+=t; runs[-1][3]=x1
            else: runs.append([k,t,x0,x1])
            end=max(x1,end or x1)
        def conv(k,t):
            if not k: return t
            return ''.join(x if x[:1]=='\x02' else k(x) for x in re.split(r'(\x02\d+\x03)',t))
        t=re.sub(r'[ \t\u00a0]+',' ',''.join(conv(k,t) for k,t,_,_ in runs)).strip()
        if t: ls.append(dict(y=y,x0=min([s[1] for s in ss if s[4][0]!='\x02'] or [ss[0][1]]),x1=max(s[2] for s in ss),size=size,t=t,b=all('Bold' in s[6] for s in ss if s[4][0]!='\x02' and s[4].strip())))
    return ls
def read(i,head=None,pages=None,rot=False):
    d=pymupdf.open(D+f'pdf/{i}.pdf'); f=fonts_of(d); out=[]
    allsp=[spans(p,f) for p in d]
    base=collections.Counter()
    for sp in allsp:
        for s in sp: base[round(s[3],1)]+=len(s[4])
        for s in sp:
            for w in re.findall('[A-Za-z]{2,}',s[4]): VOC[w.lower()]+=1
    B=base.most_common(1)[0][0]
    for n,p in enumerate(d):
        if pages and n+1 not in pages: continue
        sp=allsp[n]; h,v=rules(p); PG[0]=n+1
        sep=[y for y,a,b in h if 80<b-a<190 and a<200 and y>250 and not any(abs(y-y2)<3 and (a2>=b-2 or b2<=a+2) for y2,a2,b2 in h) and not any(q[1]+3<y<q[2]-3 and q[0]<b+5 for q in v)]
        foot=min(sep) if sep else None
        body=[s for s in sp if not foot or s[0]<foot+1]; notes=[s for s in sp if foot and s[0]>=foot+1]
        side=[]
        if i=='367-0': side=[s for s in body if s[3]<9 and 'Bold' in s[6] and s[1]>412]
        if i=='957-0' and n in range(6,13): side=[s for s in body if s[3]<10.6 and 'Bold' in s[6] and s[2]<203]
        body=[s for s in body if s not in side]
        ls=mklines(body,B)
        if side:
            sl=mklines(side,B); gr=[]
            for l in sl:
                if gr and l['y']-gr[-1][-1]['y']<18: gr[-1].append(l)
                else: gr.append([l])
            for g in gr:
                t=''
                for l in g: t=glue(t,l['t'])
                ls.append(dict(y=g[0]['y']-3,x0=131 if i=='367-0' else 203,x1=200 if i=='367-0' else 280,size=B,t=t,b=True,side=True))
            ls.sort(key=lambda l:l['y'])
        if head: ls=[l for l in ls if not(l['y']<150 and re.search(head,l['t']) and re.search(r'\d',l['t']) and len(l['t'])<60)]
        ls=[l for l in ls if not re.fullmatch(r'[.\s]+',l['t'])]
        fn={}
        cur=None
        for l in mklines(notes,10):
            m=re.match(r'\x02(\d+)\x03\s*(.*)',l['t'])
            m0=not m and not cur and re.match(r'([\d০-৯]{1,2})\s+(\D.*)',l['t'])
            if m0: cur=str(PG[0]*1000+int(m0[1])); fn[cur]=m0[2]
            elif m: cur=m[1] if m[1] not in fn else str(max(map(int,fn))+1); fn[cur]=m[2]
            elif cur: fn[cur]=glue(fn[cur],re.sub(r'\x02(\d+)\x03',lambda q:str(int(q[1])%1000),l['t'])).strip()
            else: fn['?']=fn.get('?','')+' '+l['t']
        out.append(dict(page=n+1,lines=ls,h=h,v=v,spans=body,notes=fn,base=B,w=p.rect.width,foot=foot))
    return out
def grid(pg):
    """tables of the page from Word's cell borders: [(top,bottom,cols,[(y0,y1)])]"""
    v=pg['v']
    if not v: return []
    xs=sorted({round(a) for a,_,_ in v}); cols=[]
    for x in xs:
        if not cols or x-cols[-1]>4: cols.append(x)
    v=sorted(v,key=lambda q:q[1]); tabs=[]
    for a,y0,y1 in v:
        if tabs and y0<=tabs[-1][1]+4: tabs[-1][1]=max(tabs[-1][1],y1); tabs[-1][2].append((a,y0,y1))
        else: tabs.append([y0,y1,[(a,y0,y1)]])
    out=[]
    for t0,t1,seg in tabs:
        cut=sorted(q[1] for q in seg); ys=[]
        for y in cut:
            if not ys or y-ys[-1]>4: ys.append(y)
        c=[]
        for x in sorted(round(a) for a,_,_ in seg):
            if not c or x-c[-1]>4: c.append(x)
        out.append((t0,t1,c,list(zip(ys,ys[1:]+[t1]))))
    return out
if __name__=='__main__':
    for i,n in (('88-0',(1,2)),('952-0',(1,)),('77-0',(1,)),('367-0',(3,)),('957-0',(12,)),('462-0',(1,2)),('1025-0',(1,))):
        for p in read(i,pages=n):
            print('==',i,p['page'],[(round(a),round(b),c,len(r)) for a,b,c,r in grid(p)]); 
            for l in p['lines'][:14]: print('  ',repr(l['t'])[:130])
            print('  N',str(p['notes'])[:500])
