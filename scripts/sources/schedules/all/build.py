from eng import *
ENUM=re.compile(r'^(?:\x02\d+\x03|\[|\s|“)*(\(?[0-9০-৯]{1,3}[A-Zক-হ]{0,2}[.।)]|\([0-9০-৯]{1,3}[A-Zক-হ]{0,2}\)|\([a-zA-Z]{1,5}\)|\([অ-হ]{1,3}\)|[ক-ঢ]\)|[IVXL]+\.)')
ORD=r'(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|1st|2nd|3rd)'
SCH=re.compile(r'^[\[“"(\s\x02\d\x03]*(?:(?:the\s+)?(?:'+ORD+r'\s+)?(?:schedules?|appendix|annex(?:ure)?)(?:\s*[-–—−]?\s*(?:[IVX]+|[A-H]|\d{1,2}))?|(?:[^\s\d]{2,9}\s+)?(?:তফসিল|তপশিল|তফশিল|তফসীল|তফছিল|পরিশিষ্ট)(?:\s*[-–—−:“"\'‘]*\s*(?:[০-৯]{1,2}|[ক-হ])(?:\s*\([ক-হ]\))?)?)\s*[।\].:)”"’\'\s\x02\d\x03]*$',re.I)
ALW=re.compile(r'^(?:\x02\d+\x03|\[|\s|“)*(?:[০-৯]+(?:\.[০-৯]+)*।|[০-৯]+(?:\.[০-৯]+)+[.।]?\s)')
END=re.compile(r'(?:[;:।.,\-–—|?”"’\])]|\band|\bor|এবং|\bবা|অথবা|ও|যথা)\s*(?:\x02\d+\x03)?$')
def paras(ls,L,R,wide=True):
    """lines -> paragraphs"""
    out=[];prev=None
    near={}
    for a,b in zip(ls,ls[1:]):
        if b['y']-a['y']<1.7*b['size'] and abs(a['x0']-b['x0'])<3 and not a['b']: near[id(a)]=near[id(b)]=1
    for l in ls:
        t=l['t']; mid=(l['x0']+l['x1'])/2; w=R-L
        cen=wide and l['x0']>L+.13*w and l['x1']<R-.1*w and abs(mid-(L+R)/2)<.05*w and not ENUM.match(t) and not ALW.match(t) and not re.search(r'[;।,.]$',t) and (l['b'] or id(l) not in near) and (l['b'] or not prev or not(prev['y']>l['y']-1.7*l['size'] and not prev['b'] and prev['x1']>R-.12*w))
        new=prev is None
        if not new:
            gap=l['y']-prev['y']
            short=prev['x1']<R-(.14 if wide else .3)*w
            e=ENUM.match(t)
            if l.get('side') or prev.get('side'): new=True
            elif l['b']!=prev['b'] and wide: new=True
            elif cen!=prev['cen']: new=True
            elif cen: new=not l['b'] or gap>2.1*l['size'] or bool(re.match(r'[\[(]\s*(?:ধারা|অনু|see|sec|art)',t,re.I) or re.search(r'(?:দ্রষ্টব্য|দ্রষ্টব্য।)\s*[\])]$',prev['t']) or SCH.match(prev['t']) or SCH.match(t))
            elif ALW.match(t) or e and (END.search(prev['t']) or short) : new=True
            elif wide and short and END.search(prev['t']): new=True
            elif wide and l['x0']>prev['x0']+11 and prev['x0']<L+12 and prev['n']>0 and END.search(prev['t']): new=True
            elif gap>2.2*l['size'] and gap>0: new=True
        if new: out.append(dict(t='p',text=t,b=l['b'],cen=cen or bool(l.get('side')),side=l.get('side'),x=l['x0'],size=l['size'])); n=0
        else: out[-1]['text']=glue(out[-1]['text'],t); n+=1
        prev=dict(l,cen=cen,n=n)
    return out
def cellrows(pg,cols,y0,y1,split=None,al=False):
    """the rows of one band: lists of cell strings"""
    es=[0]+[c+1 for c in cols]+[9999]
    cs=[[] for _ in es[:-1]]
    for s in pg['spans']:
        if not (y0-1<s[0]<=y1+1): continue
        x=s[1]+2
        k=next(k for k in range(len(cs)) if es[k]-2<=x<es[k+1]-2); cs[k].append(s)
    cl=[mklines(c,pg['base'],pg['page']) for c in cs]
    if cols[0]<150 and not cl[0]: cl=cl[1:]
    if not cl[-1] and len(cl)>1 and cols[-1]>pg['w']*.75: cl=cl[:-1]
    if al:
        cuts=[y0-5]
        for a,b in zip(cl[-1],cl[-1][1:]):
            if any(abs(l['y']-b['y'])<=5 and (ENUM.match(l['t']) or b['y']-a['y']>1.65*b['size']) and l['y']>cl[-2][0]['y'] for l in cl[-2]) and re.search(r'[.;:]\s*$|\band$|Taka$|\d\]?$|centum$',a['t']):
                e=min((l for l in cl[-2]),key=lambda l:abs(l['y']-b['y'])); cuts.append(min(e['y'],b['y'])-3)
        if cl[-1] and cl[-2] and cl[-1][0]['y']>cl[-2][0]['y']+15:
            e=[l for l in cl[-2] if abs(l['y']-cl[-1][0]['y'])<=5 and ENUM.match(l['t'])]
            if e: cuts.insert(1,min(e[0]['y'],cl[-1][0]['y'])-3)
        parts=[[[l for l in c if a<=l['y']<b] for c in cl] for a,b in zip(cuts,cuts[1:]+[9e9])]
    elif split:
        st=collections.Counter()
        for k,c in enumerate(cl[1:]):
            for a,b in zip([None]+c,c):
                if a is None or b['y']-a['y']>1.65*b['size'] : st[round(b['y'])]+=1
        ys=sorted(st); cuts=[]
        for y in ys:
            n=sum(st[q] for q in ys if abs(q-y)<=3)
            first=any(abs(l['y']-y)<=3 for l in cl[0])
            if (n>=split or first and n>=1) and (not cuts or y-cuts[-1]>5): cuts.append(y-3)
        cuts=cuts or [y0]
        cuts[0]=y0-5
        parts=[[[l for l in c if a<=l['y']<b] for c in cl] for a,b in zip(cuts,cuts[1:]+[9e9])]
    else: parts=[cl]
    rows=[]
    for p in parts:
        r=[]
        for c in p:
            if not c: r.append(''); continue
            L=min(l['x0'] for l in c); R=max(l['x1'] for l in c)
            r.append('\n'.join(q['text'] for q in paras(c,L,R,False)))
        if any(r): rows.append(r)
    return rows
def tidyb(t):
    t=re.sub(r'(?<![\u0980-\u09ff])ঙ্([ক-হ](?:্[ক-হ])*)',r'\1ৈ',t)
    return re.sub(r' +([।,;:])',r'\1',re.sub(r'[ \t]+',' ',t)) if re.search('[\u0980-\u09ff]',t) else t
def vrows(pg,y0,y1,xs,mode):
    es=[0]+list(xs)+[9999]; cs=[[] for _ in es[:-1]]
    for s in pg['spans']:
        if y0<=s[0]<=y1: cs[next(k for k in range(len(cs)) if es[k]-2<=s[1]+2<es[k+1]-2)].append(s)
    cl=[mklines(c,pg['base'],pg['page']) for c in cs]
    cl=[[l for l in c if not re.fullmatch(r'কোম্পানী আইন.*|[০-৯]{3}|\d{3}',l['t'])] for c in cl]
    cuts=[y0]
    if mode=='num': # rows by the serial number in the first column, or by a new head
        cuts+=[l['y']-4 for l in cl[0] if re.fullmatch('[০-৯]+',l['t'])]
        for c in cl[2:4]:
            for a,b in zip([None]+c,c):
                if (a is None or b['y']-a['y']>2.2*b['size']) and any(abs(l['y']-b['y'])<6 and ENUM.match(l['t']) for l in cl[4]) and not ENUM.match(b['t']): cuts.append(b['y']-4)
    elif mode=='lines': cuts+=[l['y']-4 for l in cl[1]]
    else:
        L=min([l['x0'] for l in cl[0]] or [0])
        for a,b in zip([None]+cl[0],cl[0]):
            if a is None and b['y']<y0+25: continue
            st=ENUM.match(b['t']) or a and b['y']-a['y']>1.6*b['size'] and not re.search('[ক-হা-ৌ]$',a['t'])
            if not st: continue
            nx=[l for l in cl[1] if l['y']>=b['y']-5]; pv=[l for l in cl[1] if l['y']<b['y']-5]
            if mode=='fee' or not nx or not pv or ENUM.match(nx[0]['t']) or abs(nx[0]['y']-b['y'])<6 or nx[0]['y']-pv[-1]['y']>1.6*b['size']: cuts.append(b['y']-4)
    cuts=sorted(set(cuts)); rows=[]
    for a,b in zip(cuts,cuts[1:]+[9e9]):
        r=[]
        for c in cl:
            q=[l for l in c if a<=l['y']<b]
            r.append('\n'.join(p['text'] for p in paras(q,min(l['x0'] for l in q),max(l['x1'] for l in q),False)) if q else '')
        if any(r): rows.append((a,r))
    return rows
def norm(r): return re.sub(r'\W|\d','',''.join(r)).lower()
def cont(a,b,mode):
    if len(b)==8 and len(a)==8: return not any(b[2:6]) and not b[0]
    """is row b, first on a page, the rest of row a?"""
    if len(a)!=len(b) or b[0].strip() and mode!='nofirst': return False
    lo=[y for y in b if re.match(r'[a-z,;)]',y)]
    op=[1 for x,y in zip(a,b) if y and x and not re.search(r'[.;:।)\]–-]\s*$',x) and not re.match(r'Ditto',y)]
    return bool(lo or op)
def items(pgs,L=None,R=None,split=None,heads=(),mode='',al=False,ext=0):
    out=[];hd=set()
    for pg in pgs:
        tabs=[t for t in grid(pg) if len(t[2])>=2 or len(t[3])>1] if pg['v'] else []
        ev=[];used=[]
        for a,b,cols,bands in tabs:
            for y0,y1 in bands:
                for r in cellrows(pg,cols,y0,y1+(ext if (y0,y1)==bands[-1] else 0),split,al): ev.append((y0,'r',r))
            used.append((a,b+ext))
        for y0,y1,xs,mode in pg.get('vt',()):
            for y,r in vrows(pg,y0,y1,xs,mode): ev.append((y,'r',r))
            used.append((y0,y1))
        free=[l for l in pg['lines'] if not any(a-1<l['y']<=b+1 for a,b in used)]
        # free lines in stretches between tables
        st=[]
        for l in free:
            if st and not any(st[-1][-1]['y']<a<l['y'] for a,b in used): st[-1].append(l)
            else: st.append([l])
        LL=L or min([l['x0'] for l in free] or [0]); RR=R or max([l['x1'] for l in free] or [1])
        for s in st: 
            for q in paras(s,LL,RR): ev.append((s[0]['y'],'p',q))
        ev.sort(key=lambda e:e[0]); first=True
        for y,k,q in ev:
            if k=='r':
                if any(re.search(h,' '.join(q).replace('\n',' ')) for h in heads):
                    if norm(q) in hd: continue
                    hd.add(norm(q)); out.append(dict(t='h',cells=q,page=pg['page'])); continue
                pr=out[-1] if out else None
                if first and pr and pr['t']=='r' and pr['page']!=pg['page'] and (cont(pr['cells'],q,mode) if not pg.get('vt') else len(pr['cells'])==len(q) and not(q[0].strip())):
                    pr['cells']=[glue(a,b) if not ENUM.match(b) else a+('\n' if a else '')+b for a,b in zip(pr['cells'],q)]
                else: out.append(dict(t='r',cells=q,page=pg['page']))
            else:
                pr=out[-1] if out else None
                if first and pr and pr['t']=='p' and not q['cen'] and not pr['cen'] and not ENUM.match(q['text']) and not re.search(r'[.;:।?”\])-]\s*(\x02\d+\x03)?$',pr['text']) and not(pr['b']!=q['b']): pr['text']=glue(pr['text'],q['text'])
                else: out.append(dict(q,page=pg['page']))
            first=False
    for x in out:
        if x['t']=='p': x['text']=tidyb(heal(x['text']))
        else: x['cells']=[tidyb(heal(c.strip())) for c in x['cells']]
    return [x for x in out if x['t']=='p' or any(re.sub(r'[\s.]','',c) for c in x['cells'])]
def show(its,a=0,b=None,w=170):
    for i,x in enumerate(its[a:b]):
        if x['t']=='p': print(a+i,x['page'],('C' if x['cen'] else ' ')+('B' if x['b'] else ' '),repr(x['text'])[1:w])
        else: print(a+i,x['page'],x['t'].upper(),' | '.join(c.replace('\n',' ⏎ ')[:w] for c in x['cells']))
