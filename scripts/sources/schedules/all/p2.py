"""out/*.pkl -> clean items, titles, checks -> t261/fin/<slug>.pkl"""
import pickle,json,re,sys,os,collections,concurrent.futures as F
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
import build
from g2 import split,SEC,key
NM=r'(?:(?:the\s+)?(?:'+build.ORD+r'\s+)?(?:schedules?|appendix)(?:\s*[-–—−]?\s*(?:[IVX]+|[A-H]|\d{1,2})\b)?|(?:(?:প্রথম|দ্বিতীয়|তৃতীয়|চতুর্থ|পঞ্চম|ষষ্ঠ|সপ্তম|অষ্টম|নবম|দশম)\s+)?(?:তফসিল|তপশিল|তফশিল|তফ্সিল|তফসীল|তফিসল|পরিশিষ্ট)(?:\s*[-–—−:]?\s*(?:[০-৯]{1,2}(?:\s*\([ক-হ]\))?|[ক-হ](?![\u0980-\u09ff])))?)'
INL=re.compile(r'^([\[“"‘(\s\x02\d\x03]*'+NM+r'\s*[।:.]?)\s+(.+)$',re.I|re.S)
EN=re.compile(r'(দ্রষ্টব্য[।.]?\s*[\])]|\bsections?[^\])]{1,60}[\])])\s+(?=\S)',re.I)
def loosen(it):
    o=[]
    for x in it:
        if o and x['t']=='p' and o[-1]['t']=='p' and re.fullmatch(r'[‘“"(]?(?:[IVX]{1,4}|[০-৯]{1,2}|[ক-ঙ])[’”")]?',x['text'].strip()) and re.fullmatch(r'[\[(]?(?:the )?(?:schedule|তফসিল|তপশিল)[-–—:]?',o[-1]['text'].strip(),re.I): o[-1]=dict(o[-1],text=o[-1]['text'].strip().rstrip('-–—:')+('-' if bn(x['text']) else ' ')+x['text'].strip(),cen=True); continue
        if x['t']=='p' and re.fullmatch(r'[\s_⎯―—–=-]{2,}',x['text']): continue
        o.append(x)
    it=o; out=[]
    for k,x in enumerate(it):
        if x['t']=='p' and len(x['text'])<420 and (x['cen'] or x['b'] or k<3):
            m=None if build.SCH.match(x['text']) else INL.match(x['text'])
            if m and (x['cen'] or x['b'] or re.match(r'[\[(−-]',m[2])) and not re.match(r'(?:was|of the .{0,20}(?:act|code)|is|to|এর|এ |তে|মোতাবেক|অনুযায়ী|\S*কলাম)\b',m[2],re.I):
                out.append(dict(x,text=m[1].strip(),cen=True)); r=m[2].strip(); e=EN.search(r) if SEC.match(r) else None
                if e: out.append(dict(x,text=r[:e.end(1)],cen=True)); r=r[e.end():]; out.append(dict(x,text=r,cen=x['cen'] and len(r)<130))
                else: out.append(dict(x,text=r,cen=bool(SEC.match(r)) or x['cen'] and len(r)<130))
                continue
            if x['cen'] or x['b']:
                e=EN.search(x['text']) if SEC.match(x['text']) else None
                if e and len(x['text'])>e.end()+3: out+= [dict(x,text=x['text'][:e.end(1)]),dict(x,text=x['text'][e.end():])]; continue
        out.append(x)
    return out
Z=re.compile('\x02\\d+\x03')
def unglue(it):
    out=[]
    D=str.maketrans('০১২৩৪৫৬৭৮৯','0123456789'); B=str.maketrans('0123456789','০১২৩৪৫৬৭৮৯')
    for k,x in enumerate(it):
        if x['t']!='p' or x['cen']: out.append(x); continue
        t=x['text']; nx=it[k+1]['text'] if k+1<len(it) and it[k+1]['t']=='p' else ''
        while True:
            m=re.match(r'^[\[\s]*(?:([০-৯]{1,3})(।)|(\d{1,3})(\.)|\(([০-৯]{1,3}|\d{1,3})(\)))\s',t)
            if not m: break
            a=m[1] or m[3] or m[5]; n=int(a.translate(D))+1; b=str(n).translate(B) if a[0] in '০১২৩৪৫৬৭৮৯' else str(n)
            pat=(r'\('+b+r'\)' if m[5] else b+re.escape(m[2] or m[4]))
            q=re.search(r'\s'+pat+r'\s+(?=[A-Z\u0980-\u09ff(\[])',t[m.end():])
            if not q or re.match(r'[\[\s]*'+pat,nx) or re.search(r'(?:section|ধারা|article|act|no\.?|এবং|and|,|or|বা|to|the)$',t[:m.end()+q.start()].strip(),re.I): break
            c=m.end()+q.start(); out.append(dict(x,text=t[:c].strip())); t=t[c:].strip()
        out.append(dict(x,text=t))
    return out
bn=lambda t:bool(re.search('[\u0980-\u09ff]',t))
SMALL={'of','the','and','for','in','to','by','on','a','an','or','with','under','from','at','as'}
def tcase(t):
    if t.upper()!=t: return t
    return re.sub(r'\b(?:I|V|X)[ivx]+\b',lambda m:m[0].upper(),tcase_(t))
def tcase_(t):
    w=t.lower().split(' '); return ' '.join(q if k and q.strip('(),.') in SMALL else re.sub('[a-z]',lambda m:m[0].upper(),q,count=1) for k,q in enumerate(w))
def title(items,only):
    tx=[Z.sub('',i['text']).strip() if i['t']=='p' else None for i in items[:7]]
    nm=re.sub(r'^[\s\[“"‘(]+|[\s\]”"’).।:]+$','',tx[0]); nm=re.sub(r'\s+',' ',nm); nm=tcase(nm)
    if re.search(r'\([ক-হ]$',nm): nm+=')'
    sub=None
    for i,t in zip(items[1:6],tx[1:6]):
        if t is None or not(i['cen'] or i['b']): break
        if SEC.match(t) or re.fullmatch(r'[\W\d]*',t): continue
        if re.match(r'\W*(?:part|chapter|প্রথম অংশ|প্রথম খ|অংশ|খণ্ড|খন্ড|repealed|omitted|\* ?\*)',t,re.I): break
        sub=re.sub(r'^[\[“"(\s]+(?=\S)|[\s:।.―—–-]+$','',t); break
    if sub and sub.count(']')>sub.count('['): sub=sub.replace(']','')
    if sub and sub.count('[')>sub.count(']'): sub=sub.replace('[','')
    if sub and sub.count(')')>sub.count('('): sub=sub.rstrip(')')
    if sub and 3<len(sub)<=110: return f"{tcase(sub)} ({nm[0].upper()+nm[1:]})"
    return nm[0].upper()+nm[1:]
VC=None
def vocab():
    global VC
    if VC is None: VC={l.split('|')[0].lower() for l in open(T+'vocab.txt') if '|' in l}
    return VC
D10=str.maketrans('০১২৩৪৫৬৭৮৯','0123456789')
def seqgaps(items):
    """main numbered paragraphs that skip a number"""
    g=[];last=None
    for x in items:
        if x['t']!='p': continue
        if x['cen']: 
            if build.SCH.match(x['text']): last=None
            continue
        m=re.match(r'^[\[“\s\x02\d\x03]*?([০-৯]{1,3})।|^[\[\s]*(\d{1,3})\.(?!\d)',x['text'])
        if m:
            n=int((m[1] or m[2]).translate(D10))
            if last is not None and n!=last+1 and n!=1 and n!=last: g.append((last,n))
            last=n
    return g
SIG=re.compile(r'হাওলাদার|মুদ্রণালয়|web site|www\.|^(?:সিনিয়র |অতিরিক্ত |ভারপ্রাপ্ত )?সচিব।?$|^(?:ড\. )?(?:মোঃ|মোহাম্মদ|মোছাঃ) \S+(?: \S+){0,3}$|উপপরিচালক|তেজগাঁও')
def unsign(it):
    cut=[]
    while len(it)>3 and it[-1]['t']=='p' and SIG.search(Z.sub('',it[-1]['text']).strip()): cut.append(it.pop()['text'])
    return cut
def f(x):
    i=f"{x['slug']}~{x['k']}"; d=pickle.load(open(T+f'out/{i}.pkl','rb'))
    allit=loosen(d['pre']+[y for s in d['secs'] for y in s[1]])
    pre,se=split(allit); w=[]
    sig=unsign(se[-1][1]) if se else []
    for s in se: s[1][:]=unglue(s[1])
    for q in sig: d['log'].append(('sig',0,q))
    for s in se:
        for y in s[1]:
            if y['t']=='p' and y['b'] and not y['cen'] and (len(y['text'])>150 or re.match(r'^\W*(?:[০-৯]+।|\d+\.)',y['text']) and len(y['text'])>70): y['b']=False
    txt=lambda it:'\n'.join(Z.sub('',i['text']) if i['t']=='p' else '\n'.join(Z.sub('',c) for c in i['cells']) for i in it)
    if not se: w.append('nosplit')
    prt=txt(pre)
    if re.search('তফসিল|তপশিল|schedule',prt[-300:],re.I) and se: w.append('pre-sched')
    t=txt(y for s in se for y in s[1])
    v=vocab(); W=re.findall('[\u0980-\u09ff]{2,}|[A-Za-z]{3,}',t); unk=[q for q in W if q.lower() not in v and not q.translate(D10).isdigit()]
    ub=len([q for q in unk if bn(q)])/max(1,len([q for q in W if bn(q)])) if any(map(bn,W)) else 0
    if ub>.09: w.append('unk%.2f'%ub)
    if re.search('[\ue000-\uf8ff\ufffd\x04-\x08]',t): w.append('badchar%d'%len(re.findall('[\ue000-\uf8ff\ufffd\x04-\x08]',t)))
    ls=len(re.findall('(?<![\u0980-\u09ff])[া-ৌ্ৗ]|[\u0980-\u09ff][†‡ƒ„]|্ত্ম|শ্তি|�',t))
    if ls: w.append('signs%d'%ls)
    miss=set(m for s in se for y in s[1] for m in re.findall('\x02(\\d+)\x03',y['text'] if y['t']=='p' else ' '.join(y['cells'])))-set(d['N'])
    if miss: w.append('nomark%d'%len(miss))
    if d['unres']: w.append('unres')
    gp=[g for s in se for g in seqgaps(s[1])]
    if len(gp)>1: w.append('gaps%d'%len(gp))
    rows=sum(y['t']!='p' for s in se for y in s[1])
    if rows: w.append('rows%d'%rows)
    gl=len(re.findall(r'[;।:] (?:\((?:[ক-হ]|[a-z]|[ivx]{1,4})\)|[০-৯]{1,2}।) ',t))
    if gl>1: w.append('glued%d'%gl)
    S=[(f's{k+1}',title(s[1],len(se)==1),s[1]) for k,s in enumerate(se)]
    pickle.dump(dict(secs=S,N=d['N'],w=w,pre=prt,miss=miss,gaps=gp,unk=collections.Counter(unk).most_common(12),log=d['log'],unres=d['unres']),open(T+f'fin/{i}.pkl','wb'))
    return x['slug'],x['pages'],w,[(s[1],len(s[2])) for s in S],prt,gp
if __name__=='__main__':
    os.makedirs(T+'fin',exist_ok=True); L=json.load(open(T+'prof.json'))
    if len(sys.argv)>1: L=[r for r in L if r['slug'] in sys.argv[1:]]
    with F.ProcessPoolExecutor(6) as e: R=list(e.map(f,L,chunksize=8))
    json.dump(R,open(T+'fin.json','w'),ensure_ascii=False)
    c=collections.Counter(re.sub(r'[\d.]+$','',q) for r in R for q in r[2]); print(c); ok=[r for r in R if not r[2]]; print('clean',len(ok),'only rows',sum(all(q.startswith('rows') for q in r[2]) and bool(r[2]) for r in R))
    print('nosplit',[r[0] for r in R if 'nosplit' in r[2]])
    for r in R:
        q=[a for a in r[2] if not a.startswith('rows')]
        if q: print(r[0][:50],r[1],r[2])
