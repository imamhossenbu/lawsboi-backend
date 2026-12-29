import pickle
from build import *
import eng
P=read('75-0',head=r'Criminal Procedure|\[?1898')
N={k:v for p in P for k,v in p['notes'].items()}
EN=re.compile(r'^(?:\x02\d+\x03|\[)*(\(\d+\)|\([a-c]\)|\d+\.?\s|Secondly|Thirdly|Fourthly)')
WD=re.compile(r"\b(of|at|the|said|that|to|Taka|in|on|this|within|named|me|before|No\.|for|by|section|satisfaction|sureties in|from|and|dated)$")
out=[]; prev=None
def new(t,l,**k): out.append(dict(t='p',text=t,b=False,cen=False,page=l['pg'],**k)) if 0 else out.append(dict(dict(t='p',text=t,b=False,cen=False,page=l['pg']),**k))
for p in P[125:161]:
    n=p['page']; sp=[s for s in p['spans'] if s[1]>=84 and not(s[0]<115 and n!=127) and 'Calibri' not in s[6]]
    if n==127: sp=[s for s in sp if not s[0]>690]
    side=[s for s in sp if 143<=n<=148 and 'Bold' in s[6] and s[2]<235 and s[4].strip()]
    sp=[s for s in sp if s not in side]
    hy=[y for y in {q[0] for q in sp} if re.search(r'Criminal Procedure',' '.join(q[4] for q in sorted(sp,key=lambda q:q[1]) if abs(q[0]-y)<2)) and re.search(r'1898: Act V',' '.join(q[4] for q in sp if abs(q[0]-y)<2))]
    sp=[q for q in sp if not any(abs(q[0]-y)<3 for y in hy)]
    rows=collections.defaultdict(list)
    for s in sp: rows[next((y for y in rows if abs(y-s[0])<2),s[0])].append(s)
    ex=[]
    for y,r in rows.items():
        r=sorted([s for s in r if s[4].strip()],key=lambda s:s[1])
        for a,b in zip(r,r[1:]):
            ga=a[2]-(a[2]-a[1])/max(1,len(a[4]))*(len(a[4])-len(a[4].rstrip()))
            if b[1]-ga>20 and not(re.fullmatch(r'\s*\(?(Seal|Signature)\)?\s*',a[4]) or re.search(r'Seal|Signature',b[4]) or b[4].strip()=='(' or a[4].strip()==')'): ex.append((y,ga+3,b[1]-3,11.0,' …… ',None,'x'))
    sp=[(*s[:4],re.sub(r' {7,}',' …… ',s[4]),*s[5:]) for s in sp]+ex
    ls=mklines(sp,11,n)
    if not ls: continue
    L=min(l['x0'] for l in ls if l['x0']>100); R=sorted(l['x1'] for l in ls)[int(len(ls)*.72)]
    sd=mklines(side,11,n); g=[]
    for l in sd:
        if g and l['y']-g[-1][-1]['y']<18: g[-1].append(l)
        else: g.append([l])
    sides=[(q[0]['y'],' '.join(l['t'] for l in q)) for q in g]
    start={}
    ls=[l for l in ls if not re.fullmatch(r'[\s.\-_…]+',l['t']) and not(re.match(r'408 .*Criminal Proc',l['t']) or 'III.– BOND AND BAIL' in l['t'] and n==127) ]
    first=True
    for l in ls:
        l['pg']=n; t=l['t']; mid=(l['x0']+l['x1'])/2; ind=l['x0']-L
        cen=ind>.12*(R-L) and l['x1']<R-.1*(R-L) and abs(mid-(L+R)/2)<18
        hd=l['b'] and not t.startswith('[Dir') or re.match(r'^\(?See (section|Section)|^\(Schedule V|^\[“MEMO|^\(See',t.strip('\x02\x03 0123456789')) or t.strip() in('or','[or') and cen 
        gap=l['y']-prev['y'] if prev and not first else 99
        pt=out[-1]['text'] if out else ''
        openp=prev and not prev['hd'] and not re.search(r'(?:[.;:–—]|\]|\))\s*$',pt)
        if re.search(r'\((Seal|Signature)\)|^\(?Signature|^\[Signature and',t) and len(t)<40: new(re.sub(r'\)\s*\(',')        (',t),l,sig=True); l['hd']=True
        elif hd:
            pv=out[-1] if out else None
            if pv and pv.get('head') and l['b'] and prev['b'] and gap<16: pv['text']+=' '+t
            else: new(t,l,cen=True,head=True)
            l['hd']=True
        else:
            l['hd']=False
            if prev and not prev['hd'] and WD.search(pt) and prev['x1']<prev['R']-35: pt=out[-1]['text']=pt+' ……'
            cont=prev and not prev['hd'] and (openp or 0) and not EN.match(t) and not re.match(r'(WHEREAS|Dated this|Given under|This is to|You are hereby|To (the|of|\())',t)
            if prev and not prev['hd'] and not cont and not first and gap<16 and abs(l['x0']-prev['x0'])<4 and prev['k'] and not EN.match(t) and not re.match(r'Dated|Given',t): cont=True
            if not prev is None and not prev['hd'] and not cont and gap<16.5 and ind<4 and not EN.match(t) and not re.match(r'(WHEREAS|Dated this|Given under|This is to|To )',t): cont=True
            if n==126 and EN.match(t) : cont=False
            if prev and not prev['hd'] and not cont and (re.match(r'[a-z,]|\(or |\(name\)',t)) and gap<17: cont=True; out[-1]['text']+=' ……' if prev['x1']<prev['R']-35 and not out[-1]['text'].endswith('……') and not pt.endswith(';') else ''
            if cont:
                if ind>25 and not(143<=n<=148) and not pt.endswith('……') and WD.search(pt): t='…… '+t
                out[-1]['text']=glue(out[-1]['text'],t); l['k']=True
            else: new(t,l,y=l['y']); l['k']=False
        l.setdefault('k',False); l['R']=R; prev=l; first=False
    for y,t in sides:
        c=[k for k,x in enumerate(out) if x['page']==n and x.get('y') and x['y']<y+3]
        k=c[-1] if c else next(k for k,x in enumerate(out) if x['page']==n)
        out.insert(k,dict(t='p',text=t.rstrip('.'),b=True,cen=True,page=n,head=True))
for x in out: x['text']=re.sub(r'(…… ?)+','…… ',re.sub(r'\s+',' ',x['text'])).replace('…… ,','……,').replace('…… .','…….').replace('…… ;','……;').strip() if not x.get('sig') else x['text']
pickle.dump((out,N),open('75f.pkl','wb'))
k=next(k for k,x in enumerate(out) if x['page']==128)
out.insert(k,dict(t='p',text='III.– BOND AND BAIL-BOND AFTER ARREST UNDER A WARRANT',b=True,cen=True,page=128,head=True))
o=[]
for x in out:
    t=x['text']
    if not x.get('sig'):
        t=re.sub(r'\b(18|19) ?(?:……)?\.$',r'\1…….',t); t=re.sub(r'\b(of|at|in|by|Taka|Act) ,',r'\1 ……,',t); t=re.sub(r'\bTaka \.',r'Taka …….',t); t=re.sub(r'\b(day) (?=to bring|in obedience|of to bring)',r'\1 ',t); t=re.sub(r'\b(this) day of ……',r'\1 …… day of ……',t); t=re.sub(r'\b18 , ',r'18……, ',t); t=re.sub(r'\b18 (?:……)([ ,])',r'18……\1',t)
        t=re.sub(r'\bday of (?=(18|to|in)\b)','day of …… ',t)
        if x['page']==126: t=re.sub(r'^(\d+\.?) …… ',r'\1 ',t).replace('9 Phys','9. Phys')
    if ' [Direction:' in t: a,b=t.split(' [Direction:'); o+=[dict(x,text=a),dict(x,text='[Direction:')]; continue
    o.append(dict(x,text=t.strip()))
k=next(k for k,x in enumerate(o) if x['page']==147 and x['text'].endswith('Court of High Court Division') or x['page']==147 and x['text'].startswith('That you, on or about') )
o[k]['text']=re.sub(r'the Court of( Session or \[)?( High Court Division)?$','the Court of Session or [High Court Division/Magistrate, as the case may be].',o[k]['text'])
o[k+1:k+1]=[dict(o[k],text=t) for t in ('And you, the said (name of accused), stand further charged that you, before the committing of the said offence, that is to say, on the …… day of ……, had been convicted by the (state Court by which conviction was had) at …… of an offence punishable under Chapter XVII of the Penal Code, with imprisonment for a term of three years, that is to say, the offence of house-breaking by night (describe the offence in the words used in the section under which the accused was convicted), which conviction is still in full force and effect, and that you are thereby liable to enhanced punishment under section 75 of the Penal Code.','And I hereby direct that you be tried, etc.')]
for k,x in enumerate(o):
    x['text']=x['text'].replace('XLIX of …… 1978','XLIX of 1978')
    if x['text'].startswith(', and in case of making'): o[k-1]['text']+=' ……'+x['text']; x['text']=''
o=[x for x in o if x['text']]
out=o; pickle.dump((out,N),open('75f.pkl','wb'))
for i,x in enumerate(out): print(i,x['page'],'H' if x['cen'] else ' ',x['text'][:600].replace('\x02','<').replace('\x03','>'))
print({k:v[:160] for k,v in N.items() if k!='?' and int(k)>=117000 or k=='?'})
