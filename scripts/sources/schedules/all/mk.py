import pickle,re,json
from build import tidyb,ENUM
Z=re.compile('\x02(\\d+)\x03')
def load(i): return pickle.load(open(f'a-{i}.pkl','rb'))
def P(t,cen=False,b=False): return dict(t='p',text=t,cen=cen,b=b,page=0)
def H(t): return P(t,True,True)
def R(*c): return dict(t='r',cells=list(c),page=0)
def cut(row,*parts):
    """split one row: parts=(left start text or None, right text)"""
    l=row['cells']; k=len(l)-2; T=l[k]; at=[]
    for s,_ in parts: 
        assert s is None or T.count(s)==1,(s,T); at.append(0 if s is None else T.index(s))
    out=[]
    for n,((s,r),a) in enumerate(zip(parts,at)):
        e=at[n+1] if n+1<len(at) else len(T)
        c=[x if n==0 else '' for x in l[:k]]+[T[a:e].strip(),r]; out.append(dict(row,cells=c))
    assert norm(''.join(r or '' for _,r in parts))==norm(l[k+1]),(l[k+1],parts)
    return out
def norm(t): return re.sub(r'\s','',t)
MARK=re.compile(r'^(\(?[০-৯0-9]{1,3}[ক-হA-Z]{0,2}[।.)]|\([০-৯0-9]{1,3}[ক-হA-Z]{0,2}\)|\([a-zA-Z]{1,5}\)|\([অ-হ]{1,3}\)|[IVXL]+\.)\s*(.+)$',re.S)
HY=re.compile(r'\b(non|co|re|set|sub|Re)(commissioned|partner|off|delivery|feasance|acceptance|surety|trustee|marriage|hearing|lease|conveyance|section|paragraph)\b')
def hy(t): return HY.sub(lambda m:m[0] if m[0] in('relating','resection') else m[1]+'-'+m[2],t)
def blocks(items,N):
    notes=[];ids={};out=[]
    def nt(t):
        u=[]
        for m in Z.findall(t):
            assert m in N,('note?',m,t[:80])
            if m not in ids: notes.append(re.sub(r'\s+',' ',tidyb(N[m])).strip()); ids[m]=len(notes)
            if ids[m] not in u: u.append(ids[m])
        return u
    cl=lambda t:hy(re.sub(r'\s+',' ',re.sub(r'\[ +','[',Z.sub('',t))).strip())
    for x in items:
        if x['t']=='p':
            u=nt(x['text']); t=cl(x['text']); 
            if not t: continue
            if x['cen'] or x['b']: b=dict(kind='head',text=t)
            else:
                m=MARK.match(t); b=dict(kind='para',text=t)
                if m: b=dict(kind='para' if re.match(r'[(]?[০-৯0-9IVXL]',m[1]) and not re.match(r'\([ivxl]+\)',m[1]) else 'clause',mark=m[1],text=m[2])
        else:
            u=nt(' '.join(x['cells'])); c=['\n'.join(cl(q) for q in y.split('\n') if cl(q)) for y in x['cells']]
            if not any(c): continue
            b=dict(kind='row',cells=c,text=' | '.join(q.replace('\n',' ') for q in c if q))
            if x['t']=='h' or x.get('h'): b['head']=True
        if u: b['notes']=u
        out.append(b)
    return out,notes
def bad(bl):
    r=[]
    for b in bl:
        t=json.dumps(b,ensure_ascii=False)
        if re.search('[\x00-\x08\ue000-\uf8ff\ufffd]',b['text']): r.append(b['text'][:90])
    return r
LAWS={}
def law(slug,part,secs,N):
    """secs: [(n,title,items,explanation)]"""
    L=[]
    for n,title,it,ex in secs:
        b,nt=blocks(it,N); assert b,(slug,n); w=bad(b)
        if w: print('BAD',slug,n,w[:4])
        L.append((n,title,b,nt,ex))
    LAWS[slug]=(part,L)
def sql(slug,end='commit'):
    part,L=LAWS[slug]; q=lambda t:'null' if t is None else '$q$'+t+'$q$'
    s=f"begin;\nwith p as (insert into law_parts(law_slug,part_id,title,range,sort_order) select '{slug}','schedules',{q(part)},'',(select max(sort_order)+1 from law_parts where law_slug='{slug}') returning id), b as (select max(sort_order) m from law_sections where law_slug='{slug}')\ninsert into law_sections(law_slug,part_id,n,title,body,notes,explanation,sort_order)\n"
    s+='\nunion all '.join(f"select '{slug}',p.id,{q(n)},{q(t)},{q(json.dumps(b,ensure_ascii=False))}::jsonb,{q(json.dumps(nt,ensure_ascii=False))}::jsonb,{q(ex)},b.m+{i+1} from p,b" for i,(n,t,b,nt,ex) in enumerate(L))
    return s+f";\n{end};\n"
def dump(slug,w=200):
    for n,t,b,nt,ex in LAWS[slug][1]:
        print('######',slug,n,t,len(b),'blocks',len(nt),'notes'); 
        if ex: print('   EX:',ex)
        for x in b: print({'head':'##','row':'|','para':'P','clause':'C'}[x['kind']]+('H' if x.get('head') else ''),x.get('mark',''),x['text'][:w],x.get('notes',''))
