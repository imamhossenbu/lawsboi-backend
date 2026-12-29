# ---- last touches on the cleaned text
def sub_(s_,prs,ids=None):
    n=0
    for x in LAWS[s_][1]:
        for y in x[2]:
            def f(t):
                global hits
                for a,b in prs:
                    if a in t: hits.add(a); t=t.replace(a,b)
                return t
            y['text']=f(y['text'])
            if y.get('cells'): y['cells']=[f(c) for c in y['cells']]
hits=set()
N_=[('নিির্র্দষ্ট','নির্দিষ্ট'),('নোাটশ','নোটিশ'),('সাির্র্টফিকেট','সার্টিফিকেট'),('নজরম্নল','নজরুল'),('নারম্নলী','নারুলী'),('উন্ন্য়নের','উন্নয়নের'),('ব্যতীতই-রিক্সা','ব্যতীত ই-রিক্সা'),('জে,্ এল','জে, এল'),('মলিস্ লিঃ','মিলস্ লিঃ'),('উলিস্নখিত','উল্লিখিত'),('ডিপেস্নামা','ডিপ্লোমা'),('ে্ত গত্রে','ক্ষেত্রে'),('নিষ্ঙ্ত্তি','নিষ্পত্তি'),('নিম্নবর্ণিত— গমতা','নিম্নবর্ণিত ক্ষমতা'),('সৃুবিধা','সুবিধা'),('গভর্ণস্র্','গভর্ণর্স')]
N_+=[('বিশ্ব রিাড','বিশ্ব রোড'),('স্পেশালাইজ্ ড','স্পেশালাইজড')]
for s_ in g: sub_(s_,N_)
for x in LAWS[[q for q in g if 'nursing' in q][0]][1]:
    for y in x[2]:
        c=y.get('cells') or []
        for i in range(1,len(c)):
            if re.match('[\u09be-\u09cd]',c[i]): c[i-1]+=c[i]; c[i]=''; y['text']=' | '.join(q for q in c if q); print('vowel',c)
print('unused',[a for a,_ in N_ if a not in hits]); hits=set()
s=[q for q in g if q.startswith('sylhet')][0]; b=sec(s,'s1')[2]
def ix(t): 
    k=[i for i,y in enumerate(b) if y['text'].startswith(t)]; assert len(k)==1,(t,len(k)); return k[0]
k=[i for i,y in enumerate(b) if y.get('mark')=='৬।'][0]; m=re.match(r'.*ওয়ার্কস কমিটি \(১\) (.*)$',b[k]['text'],re.S); assert m
b[k:k+1]=[H('পরিকল্পনা, উন্নয়ন ও ওয়ার্কস কমিটি'),{**b[k],'text':'পরিকল্পনা, উন্নয়ন ও ওয়ার্কস কমিটি নিম্নবর্ণিত কার্যাবলী সম্পাদন করিবে, যথাঃ-'},P(m[1],'(১)')]
k=[i for i,y in enumerate(b) if (y.get('mark') or '')+y['text'][:18]=='৮।(১) ডরমিটরীর তত্ত']; k=k or [i for i,y in enumerate(b) if 'ডরমিটরীর তত্ত্বাবধায়ক' in y['text']]; k=k[0]
assert 'শর্তে ডরমিটরী ২' in b[k]['text']; b[k]['text']=b[k]['text'].replace('শর্তে ডরমিটরী ২','শর্তে ২'); b.insert(k,H('ডরমিটরী'))
k=[i for i,y in enumerate(b) if 'কর্তৃক হল নির্ধারিত' in y['text']][0]; b[k]['text']=b[k]['text'].replace('কর্তৃক হল নির্ধারিত','কর্তৃক নির্ধারিত'); b.insert(k,H('হল'))
k=[i for i,y in enumerate(b) if y['text'].endswith('গ্রাজুয়েট উপরিউক্তভাবে')][0]; b[k]['text']+=' '+b.pop(k+1)['text']
s=[q for q in g if q.startswith('local-gov')][0]
for x in LAWS[s][1]:
    for y in x[2]:
        for f in ('mark','text'):
            if y.get(f): y[f]=re.sub(r'^(\[?[০-৯]+)\. ([০-৯]+)',r'\1.\2',y[f])
        t=y['text']; m=re.match(r'^([০-৯]+\.) ?([০-৯]+\.?) (.*)',(y.get('mark') or '')+' '+t if y.get('mark') else t,re.S)
        if m and x[0]=='s3': y.update(kind='para',mark=m[1]+m[2],text=m[3])
        elif x[0]=='s3' and y['kind']=='head' and re.search(r'[—]$',t): y['kind']='para'
s='succession-act-1925'; x=LAWS[s][1][0]
x[2]=x[2][:3]+R([["Great Grandfather's Father — 4",'','',''],['Great Grandfather — 3','Great Great Uncle — 5','',''],['Grandfather — 2','Great Uncle — 4','',''],['Father — 1','Uncle — 3',"Great Uncle's son — 5",''],['THE PERSON WHOSE RELATIVES ARE TO BE RECKONED','Brother — 2','Cousin-german — 4','Second Cousin — 6'],['Son — 1','Nephew — 3','Son of the Cousin-german — 5',''],['Grandson — 2',"Son of the Nephew of Brother's Grandson",'Grandson of the Cousin-german',''],['Great Grandson','','','']],0)
for y in x[2]:
    if y.get('cells'): y['text']=' | '.join(c for c in y['cells'] if c)
pickle.dump((g,LAWS),open(T+'batch6.pkl','wb')); print('fixed')
