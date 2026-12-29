"""VAT schedules -> sections"""
import pickle,re,glob
from hand import *
_A={}
for f in glob.glob('vt[0-9]*.pkl'): _A.update(pickle.load(open(f,'rb')))
def jn(a,b):
    a,b=a.strip(),b.strip()
    if not a or not b: return a or b
    if re.match('[\u09be-\u09cd]',b): return a+b
    return a+' '+b
def row4(r,k):
    """cells of an uneven table put in k columns: (text, is a drawn cell)"""
    n=len(r)
    if n==k: G=[[i] for i in range(k)]
    elif n==12: G=[[0,1,2],[3,4,5],[6,7,8],[9,10,11]]
    elif n==5 and k==3: G=[[0],[1,2,3],[4]]
    elif n==6: G=[[0],[1],[2,3],[4,5]] if k==4 else 1/0
    elif n==4 and k==3: G=[[0],[1,2],[3]]
    else: raise Exception((n,k,r))
    o=[]
    for g in G:
        c=[r[i] for i in g if r[i] is not None]; t=''
        for x in c: t=jn(t,x)
        o.append(t if c else None)
    return o
NM='\x02\\d+\x03'
bare=lambda t:re.sub(NM,'',t or '')
HEAD=re.compile('শিরো?নামা সংখ্যা')
FX=[('বস‘র উপর স’াপিত','বস্তুর উপর স্থাপিত'),('স্বর্ণবা ','স্বর্ণ বা '),('সেবা: ) , বাংলাদেশ','সেবা: বাংলাদেশ'),('স্কুলবাস ব্যতীত রেজি','স্কুলবাস ব্যতীত) রেজি'),('ফিটনেস সনদ মালিকানা','ফিটনেস সনদ, মালিকানা')]
def table(items,k,log=None):
    """items: [(page,rows)] -> [cells]"""
    out=[]; head=None; num=None
    for p,rows in items:
        first=True
        for r in rows:
            c=row4(r,k)
            if HEAD.match(bare(c[0])) and len(bare(c[0]))<45: head=head or [x or '' for x in c]; continue
            if bare(c[0])=='(১)' and bare(c[1] or '')=='(২)': num=[x or '' for x in c]; continue
            t=[x or '' for x in c]; hd_=False
            if k==4 and len(r)==4:
                if re.fullmatch(r'[\s()০-৯]*',t[1]) and '(' in t[1]: t[1]=''
                if c[2] is None and t[1] and not re.match('[০-৯]{4}',t[1]): t=[t[0],'',t[1],'']; hd_=True
                elif c[2] and re.match(r'\(.\) .*:$',t[2],re.S) and not t[3] or c[3] is None and t[2].rstrip().endswith((':','ঃ')): hd_=True
                elif c[3] is None and c[2] is not None and re.match('[০-৯]{4}',t[1]) and out: t[3]=out[-1][3]
            if not any(bare(x).strip() for x in t): continue
            if k==4 and first and c[0]=='' and out and not out[-1][3] and not re.search('[:ঃ]$',out[-1][2].strip()): hd_=False
            if out and not hd_:
                q=out[-1]; cont=False; sep=[' ']*k
                if not t[0]:
                    if k==4 and first and c[0]=='' and (k==3 or not t[2] or not t[3] or not q[3]): cont=True
                    elif k==3 and c[2] is None: cont=True
                    elif k==4 and not t[1] and not t[3]:
                        cont=True; sep[2]='\n' if len(r)==4 else ' '
                    elif k==4 and not t[2] and not t[3]: cont=True
                    elif k==4 and len(r)==12 and not t[3] and not t[2].endswith(':') and not re.match('\\d{4}|S',t[1]): cont=True
                if bare(q[0]).endswith('হইতে') and len(r)==12 and not t[2] and not t[3]: cont=True
                if cont and first and k==4 and re.match(r'\([ক-হ০-৯]\) ',t[2]): sep[2]='\n'
                if cont:
                    if log is not None and first: log.append((p,t,q[:]))
                    for i in range(k):
                        q[i]=(q[i]+sep[i]+t[i]) if q[i] and t[i] and sep[i]=='\n' else jn(q[i],t[i])
                    first=False; continue
            first=False; out.append(t)
    for r in out:
        for a,b in FX: r[2]=r[2].replace(a,b)
        r[1]=re.sub('(?<=\\d)\\]? (?=(?:'+NM+')?\\[?\\d)|(?<=\\]) (?=(?:'+NM+')?\\[?\\d)',lambda m:m[0].replace(' ','\n'),r[1]) if not re.search('হইতে|ব্যতীত',r[1]) else r[1]
    out[:]=[x for x in out if not(k==4 and x[3]=='কর হার' and not x[2])]
    for x in out:
        x[0]=re.sub('(?<=[০-৯]) (?=[০-৯])','\n',x[0]); x[1]=x[1].replace('কোড সংশ্লিষ্ট','কোড\nসংশ্লিষ্ট')
        if k==4:
            if x[3]=='৫% )': x[3]='৫%'; x[2],n_=re.subn('(শীতাতপ [^\n)]*)\n',lambda m:m[1]+')\n',x[2]); assert n_==1
            x[3]=x[3].replace('৫০াকা','৫০ টাকা')
    j=[n for n,x in enumerate(out) if k==4 and x[0].startswith('৭৩.১৮') and '***' not in x[2] and x[2].startswith('(ক) বিভিন্ন')]
    if j:
        j=j[0]; assert out[j+2][3]==']'; out[j][2]+='\n'+out[j+1][2]+'\n'+out[j+2][2]; out[j][3]='৭.৫%]'; del out[j+1:j+3]
    i=[j for j,x in enumerate(out) if '[৬৯.১০' in x[0] and 'প্যাডেস্টাল' in x[2]]
    if i:
        i=i[0]; assert 'ট্রে' in out[i+1][2]; out[i][2]='সিরামিকের সিঙ্ক, বেসিন, প্যাডেস্টাল বেসিন, কমোড বা উহার অংশ ও বাথরুমের অন্যান্য ফিটিংস ও ফিক্সার্স (লং প্যান ব্যতীত)'; out[i+1][2]='সিরামিকের বাথটাব ও জিকুজি, শাওয়ার, শাওয়ার ট্রে'
    return head,num,out
def span(a,b):
    """[(page,y,kind,value)] from page,y to page,y"""
    return [(p,y,k,v) for p in range(a[0],b[0]+1) for y,k,v in _A[p][0] if (p,y)>=a and (p,y)<b]
def notes_of(ps): return {k%1000:v for p in ps for k,v in _A[p][1].items()}
ALLN=notes_of(sorted(_A)); assert len(ALLN)==123
def finish(bl):
    """marks to note numbers of the section"""
    use=[]
    for y in bl:
        cs=y.get('cells') or [y['text']]; n=[int(x)%1000 for c in cs for x in re.findall('\x02(\\d+)\x03',c)]; n=[x for x in n if not(x==2 and '/মি' in ''.join(cs).replace(' ',''))]
        for x in n:
            if x not in use: use.append(x)
        sup=lambda c:re.sub('(?<=মি\\.)\x02\\d*2\x03|(?<=মি\\. )\x02\\d*2\x03','²',c)
        if y.get('cells'): y['cells']=[re.sub(NM,'',sup(c)) for c in y['cells']]; y['text']=' | '.join(c.replace('\n',' ') for c in y['cells'] if c)
        else: y['text']=re.sub(NM,'',sup(y['text']))
        if n: y['notes']=sorted({use.index(x)+1 for x in n})
    return bl,[ALLN[x] for x in use]
