"""second reading: running heads, margin notes, all-bold texts; splits into schedules. -> t261/out/<slug>.pkl"""
import json,sys,re,pickle,os,time,concurrent.futures as F,traceback,collections
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
SEC=re.compile(r'^[\[(\s\x02\d\x03]*(?:ধারা|অনুচ্ছেদ|উপ-ধারা|see\b|sections?\b|articles?\b)',re.I)
def read2(i,mode='size'):
    import eng,rd,pymupdf
    from eng import spans,fonts_of,rules,mklines,glue
    log=[]; d=pymupdf.open(T+f'pdf/{i}.pdf'); f=fonts_of(d); eng.VOC.clear(); base=collections.Counter(); A=[spans(p,f) for p in d]; bold=collections.Counter()
    for sp in A:
        for s in sp:
            base[round(s[3],1)]+=len(s[4]); bold['Bold' in s[6]]+=len(s[4].strip())
            for w in re.findall('[A-Za-z]{2,}',s[4]): eng.VOC[w.lower()]+=1
    B=11 if i.startswith("intermediate-and") else base.most_common(1)[0][0]; allb=bold[True]>.6*(bold[True]+bold[False]); out=[]
    for n,p in enumerate(d):
        sp=A[n]; h,v=rules(p); eng.PG[0]=n+1; H=p.rect.height
        # running head: first row of the page
        real=[s for s in sp if s[4].strip()]
        for _ in range(2):
            if not real: break
            y=min(s[0] for s in real); row=[s for s in real if abs(s[0]-y)<4]; rest=[s for s in real if s[0]>y+4]
            t=' '.join(l['t'] for l in mklines(row,B)); 
            nx=min([s[0] for s in rest] or [9e9])
            if y<130 and (re.fullmatch(r'\W*[\d০-৯]{1,5}\W*',t) or re.search(r'গেজেট',t) or (len(t)<170 and re.search(r'[\d০-৯]{2,}',t) and (any('Italic' in s[6] for s in row) or y<112 and nx-y>22) and re.search(r'Act|Ordinance|Order|Regulation|Code|আইন|অধ্যাদেশ|আদেশ|\d{4}\s*:|^[\d০-৯]+ |[\d০-৯]+$',t) and not re.match(r'(?:the )?schedule|তফসিল|তপশিল',t,re.I))):
                log.append(('head',n+1,t)); real=rest; sp=[s for s in sp if s[0]>y+4]
            else: break
        # page number at the foot
        if real:
            y=max(s[0] for s in real); row=[s for s in real if abs(s[0]-y)<3]; t=''.join(l['t'] for l in mklines(row,B))
            if y>H*.8 and re.fullmatch(r'\W*[\d০-৯]{1,5}\W*',t) and (len(row)<3): log.append(('foot',n+1,t)); sp=[s for s in sp if s[0]<y-3]
        sep=[y for y,a,b in h if 80<b-a<190 and a<235 and y>250 and not any(abs(y-y2)<3 and (a2>=b-2 or b2<=a+2) for y2,a2,b2 in h) and not any(q[1]+3<y<q[2]-3 and q[0]<b+5 for q in v)]
        foot=min(sep) if sep else None
        if foot:
            low=[s for s in sp if s[0]>=foot+1 and s[4].strip()]
            if not low or sorted(s[3] for s in low)[len(low)//2]>B-.4: foot=None
        body=[s for s in sp if not foot or s[0]<foot+1]; notes=[s for s in sp if foot and s[0]>=foot+1]; side=[]
        if not v:
            if mode=='size':
                big=[s for s in body if s[3]>B-1.6 and s[4].strip() and not('Bold' in s[6] and s[3]<=B-.9 and (s[2]<205 or s[1]>400))]
                if len(big)>4:
                    xs=sorted(s[1] for s in big); xe=sorted(s[2] for s in big); L=xs[len(xs)//40]; R=xe[-1-len(xe)//40]
                    side=[s for s in body if s[3]<=B-.9 and s[4].strip() and (s[2]<L+2 or s[1]>R-2) and re.search('[A-Za-z\u0980-\u09ff]',s[4]) and s[2]-s[1]<115]
            seg=[]
            for q in [] if mode=='size' else sorted([q for q in body if q[4].strip()],key=lambda q:(round(q[0]),q[1])):
                if seg and abs(seg[-1][0]-q[0])<2 and -2<q[1]-seg[-1][2]<6: seg[-1][2]=max(q[2],seg[-1][2])
                else: seg.append([q[0],q[1],q[2]])
            if mode=='col': big=[q for q in seg if q[2]-q[1]>165]
            if mode=='col' and len(big)>3:
                xs=sorted(q[1] for q in big); xe=sorted(q[2] for q in big); L=xs[len(xs)//25]; R=xe[-1-len(xe)//12]
                side=[s for s in body if s[4].strip() and s[3]<=B+.2 and (s[2]<L-2 or s[1]>R+3) and s[2]-s[1]<115]
                if 'sylhet-agri' in i:
                    def far(s):
                        n=[q for q in big if abs(q[0]-s[0])<75] or big
                        return s[2]<min(q[1] for q in n)-2 or s[1]>sorted(q[2] for q in n)[-1-len(n)//12]+3
                    side=[s for s in body if s[4].strip() and s[3]<=B+.2 and s[2]-s[1]<115 and far(s)]
                rows_=[q for q in side if re.search('[A-Za-z\u0980-\u09ff]{3,}',q[4])]
                # serial numbers hanging in the margin are part of the text, notes beside it are words
                if len(rows_)<.6*len(side) or not any(q[2]-q[1]>18 for q in side): side=[]
                if sum(len(s[4]) for s in side)<3: side=[]
        body=[s for s in body if s not in side]; ls=mklines(body,B)
        if side:
            gr=[]
            for l in mklines(side,B):
                if gr and l['y']-gr[-1][-1]['y']<18: gr[-1].append(l)
                else: gr.append([l])
            for g in gr:
                t=''
                for l in g: t=glue(t,l['t'])
                ls.append(dict(y=g[0]['y']-3,x0=L+30,x1=L+90,size=B,t=t,b=True,side=True)); log.append(('side',n+1,t))
            ls.sort(key=lambda l:l['y'])
        ls=[l for l in ls if not re.fullmatch(r'[.\s_-]+',l['t'])]
        # footnotes with no rule above them: the first line that opens with a mark already used on the page
        seen=set(); extra=[]
        for k,l in enumerate(ls):
            m=re.match(r'\x02(\d+)\x03\s*(?!\[)\S',l['t'])
            if m and k>0 and (m[1] in seen or v and k>len(ls)*.4 or k>len(ls)*.3 and re.match(r'\x02\d+\x03\s*(?:The (?:word|comma|figure|heading|schedule)|ক্রমিক নং|Inserted|এস, আর, ও)',l['t'])) and re.search(r'[A-Za-z\u0980-\u09ff]',l['t']) and re.search(r'substitut|insert|omitt|added|repeal|word|প্রতিস্থাপিত|সংযোজিত|সন্নিবেশিত|বিলুপ্ত|ধারাবলে|আইন',' '.join(q['t'] for q in ls[k:k+4])): extra=ls[k:]; ls=ls[:k]; break
            seen|=set(re.findall('\x02(\\d+)\x03',l['t']))
        if allb:
            c=(min([l['x0'] for l in ls] or [0])+max([l['x1'] for l in ls] or [1]))/2
            for l in ls: l['b']=bool(l.get('side'))
        fn={};cur=None
        for l in mklines(notes,10)+extra:
            m=re.match(r'\x02(\d+)\x03\s*(.*)',l['t']); m0=not m and not cur and re.match(r'([\d০-৯]{1,2})\s+(\D.*)',l['t'])
            if m0: cur=str((n+1)*1000+int(m0[1])); fn[cur]=m0[2]
            elif m: cur=m[1] if m[1] not in fn else str(max(map(int,fn))+1); fn[cur]=m[2]
            elif cur: fn[cur]=glue(fn[cur],re.sub(r'\x02(\d+)\x03',lambda q:str(int(q[1])%1000),l['t'])).strip()
            else: fn['?']=fn.get('?','')+' '+l['t']
        out.append(dict(page=n+1,lines=ls,h=h,v=v,spans=body,notes=fn,base=B,w=p.rect.width,foot=foot))
    return out,log
MODE={'sylhet-agricultural-univ':('col',),'intermediate-and-seconda':('col',),'bangladesh-taxation-laws-':('col',)}
MODE={k[:24]:v for k,v in MODE.items()}
def key(t):
    import build
    t=re.sub(r'\x02\d+\x03','',t).lower(); m=re.search(r'first|1st|second|2nd|third|3rd|fourth|fifth|sixth|seventh|eighth|ninth|tenth|প্রথম|দ্বিতীয়|তৃতীয়|চতুর্থ|পঞ্চম|ষষ্ঠ|সপ্তম|অষ্টম|নবম|দশম|\b[ivx]+\b|\b[a-h]\b(?=[\s.\])]*$)|\d+|[০-৯]+(?:\s*\([ক-হ]\))?|(?<=[-–—−‘“"\s])[ক-হ](?=[\W]*$)',t)
    return ('app' if re.search('append|annex|পরিশিষ্ট',t) else 'sch')+(m[0] if m else '')
def split(it):
    import build
    out=[];cur=None;pre=[]
    for x in it:
        if x['t']=='p' and build.SCH.match(x['text'].strip()) and len(x['text'])<45:
            k=key(x['text'])
            if cur is None or (k!=cur[0] and k not in('sch',) and k not in [o[0] for o in out]): cur=[k,[x]]; out.append(cur); continue
        (cur[1] if cur else pre).append(x)
    return pre,out
def f(x):
    import build
    i=f"{x['slug']}~{x['k']}"
    try:
        best=None
        import p2
        for mode in MODE.get(x['slug'][:24],('size','col')):
            pg,log=read2(i,mode); its=build.items(pg); N={}; [N.update({k:v for k,v in p['notes'].items() if k!='?'}) for p in pg]
            pre,se=split(its); al=[y for s in se for y in s[1]]
            # a margin note left inside a line hides the number after it, or sits in the middle of a sentence
            score=len(p2.seqgaps(al))+3*sum(1 for q,y in zip(al,al[1:]) if q['t']==y['t']=='p' and not q['cen'] and y.get('side') and not re.search(r'[।.;:,\-–—\])”]\s*$',q['text'])and len(q['text'])>40)
            if best is None or score<best[0]: best=(score,mode,pg,log,its,N,pre,se)
            if x['pages']>140: break
        _,mode,pg,log,its,N,pre,se=best; log.append(('mode',0,mode))
        pickle.dump(dict(pre=pre,secs=se,N=N,log=log,unres={p['page']:p['notes']['?'] for p in pg if '?' in p['notes']},pages=len(pg),pg=pg if len(pg)<140 and False else None),open(T+f'out/{i}.pkl','wb')); return i,None
    except Exception: return i,traceback.format_exc()[-400:]
if __name__=='__main__':
    os.makedirs(T+'out',exist_ok=True); L=json.load(open(T+'prof.json')); L.sort(key=lambda r:-r['pages'])
    if len(sys.argv)>1: L=[r for r in L if r['slug'] in sys.argv[1:]]
    t=time.time()
    with F.ProcessPoolExecutor(6) as e: R=list(e.map(f,L))
    print(round(time.time()-t),'s; failed',[(a,b[-160:]) for a,b in R if b])
