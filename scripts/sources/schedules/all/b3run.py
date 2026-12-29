from s1 import *; from todo import todo
import sys
exec(open('b2run.py').read().split("VOC=")[1].join(["VOC=",""]).split("nj=0")[0])
SKIP='succession-act bangladesh-epz embankment-and excises-and-salt bangladesh-technical bangladesh-madrasah agricultural-pests christian-marriage police-officers chittagong-hill-tracts-labour chattogram-shahi judges-of-the-supreme-court-of-bangladesh-leave bangladesh-rehab'.split()
g=[]
for r in todo():
    if not any(a.startswith('rows') for a in r[2]) or r[1]>12 or any(r[0].startswith(q) for q in SKIP): continue
    prep(r[0]); g.append(r[0])
import patch; patch.patch(LAWS)
for s in g:
    for x in LAWS[s][1]:
        for y in x[2]:
            y['text']=glue(y['text'])
            if y.get('cells'): y['cells']=[glue(c) for c in y['cells']]; y['text']=' | '.join(q.replace('\n',' ') for q in y['cells'] if q)
def tidy(s,bl):
    out=[];i=0
    while i<len(bl):
        if bl[i]['kind']!='row': out.append(bl[i]); i+=1; continue
        j=i
        while j<len(bl) and bl[j]['kind']=='row': j+=1
        t=[dict(r) for r in bl[i:j]]; w=max(len(r['cells']) for r in t)
        for r in t: r['cells']=[re.sub(' +',' ',c).strip() for c in r['cells']]+['']*(w-len(r['cells']))
        keep=[k for k in range(w) if any(r['cells'][k] for r in t)]
        for r in t: r['cells']=[r['cells'][k] for k in keep]
        num=lambda r:len([c for c in r['cells'] if c])>1 and all(re.fullmatch(r'[(]?[0-9০-৯]{1,2}[).]?',c) for c in r['cells'])
        hd=[];k=0
        if t[0].get('head') or len(t)>1 and num(t[1]): hd=[t[0]]; k=1
        if num(t[0]): hd=[t[0]]; k=1
        if not hd and len(t)>1 and re.search(r'নং$|নম্বর|^নং|No\.?( 2)?$|^Year|^Serial|^Names?|^ক্রমিক|^Item|^ঠিকানা|^মঞ্জুরী|সারচার্জের বিষয়|^Married|^SL|^Injury',(t[0]['cells']+[''])[0]) : hd=[t[0]]; k=1
        while k<len(t) and k<3 and (num(t[k]) or t[k].get('head')): hd.append(t[k]); k+=1
        keyf=lambda r:re.sub(r'\W','',''.join(r['cells'])); H={keyf(r) for r in hd}; o=list(hd); cut=False
        for r in t[k:]:
            if hd and (keyf(r) in H): cut=True; DR.append((s,'repeat')); continue
            if cut and not r['cells'][0] and len(o)>len(hd) and any(r['cells']):
                p=o[-1]; p['cells']=[(a+' '+b).strip() for a,b in zip(p['cells'],r['cells'])]; DR.append((s,'join',[c[:25] for c in r['cells']],p['cells'][-1][-60:]))
                if r.get('notes'): p['notes']=sorted(set(p.get('notes',[])+r['notes']))
            else: o.append(r)
            cut=False
        for n,r in enumerate(o):
            r.pop('head',None)
            if n<len(hd): r['head']=True
            r['text']=' | '.join(c.replace('\n',' ') for c in r['cells'] if c)
        out+=o; i=j
    return out
DR=[]
for s in g:
    for x in LAWS[s][1]: x[2][:]=tidy(s,x[2])
print(collections.Counter(d[0][:30] for d in DR if d[1]=='repeat'))
def B(s,n):
    s=[q for q in g if q.startswith(s)][0]; return [x for x in LAWS[s][1] if x[0]==n][0][2]
def fixrow(r): r['text']=' | '.join(c.replace('\n',' ') for c in r['cells'] if c)
b=B('state-acq','s1'); assert '৩৮×৫২৫' in b[-1]['text']; b.pop()
b=B('anti-terr','s3'); assert b[-1]['cells'][-1]==']' or b[-1]['text'].strip()==']',b[-1]; b.pop()
b=B('national-sports','s1')
i=[k for k,r in enumerate(b) if r['kind']=='row' and 'বক্সিং ফেডারেশন বাংলাদেশ জুডো' in r['text']][0]; r=b[i]; t=r['cells'][-1].split(' বাংলাদেশ জুডো'); print('pair',r['cells'],b[i-1]['cells'])
b[i:i+1]=[{'kind':'row','cells':['',t[0]],'text':''},{'kind':'row','cells':['','বাংলাদেশ জুডো'+t[1]],'text':''}]
n=0
for r in b:
    if r['kind']=='row':
        n+=1; c=[q for q in r['cells'] if q]; m=re.fullmatch(r'([০-৯]*)\.?',c[0]) if len(c)>1 else None; want=str(n).translate(str.maketrans('0123456789','০১২৩৪৫৬৭৮৯'))
        if m and m[1] and m[1]!=want: print('SPORT',n,c)
        r['cells']=[want+'.',c[-1]]; fixrow(r)
b=B('development-surcharge','s1'); i=[k for k,r in enumerate(b) if r['kind']=='row' and r['cells'][0]=='১।'][0]
while i+1<len(b) and b[i+1]['kind']=='row' and not b[i+1]['cells'][0]: b[i]['cells']=[(p+' '+q).strip() for p,q in zip(b[i]['cells'],b[i+1]['cells'])]; del b[i+1]
fixrow(b[i])
b=B('right-to','s1')
hd=[r for r in b if r['kind']=='row']; it=[r for r in b if r['kind']=='para']
b[:]=[r for r in b if r['kind']!='para']+[{'kind':'row','cells':[r['mark'],r['text']],'text':r['mark']+' | '+r['text']} for r in it if r.get('mark')]+[r for r in it if not r.get('mark')]
b=B('railway-nir','s1'); k=[r for r in b if r['kind']=='row']; i=b.index(k[0]); t='['+' '.join(r['text'] for r in k)+']'; b[i:i+len(k)]=[{'kind':'para','text':t}]
for sl in ('consolidated-fund-vote','consolidated-fund-supp'):
    b=B(sl,'s1'); k=[r for r in b if r['kind']=='row']
    k[0]['cells'],k[1]['cells']=['মঞ্জুরী নং','কার্য ও উদ্দেশ্যসমূহ (হিসাবের প্রধান খাতসমূহ)','সংসদ কর্তৃক ভোটে গৃহীত','সংযুক্ত তহবিলের উপর দায়','মোট'],['','','','','']
    print(sl,[c for c in k[2]['cells']]); b.remove(k[1]); fixrow(k[0]); k[0]['head']=True; k[2]['head']=True
    b.insert(b.index(k[0]),{'kind':'para','text':'(অনধিক টাকা; অংকসমূহ হাজার টাকায়)'})
for d in DR:
    if d[1]=='join': print(d)
for n in ('s1','s2'):
    b=B('chemical',n)
    for r in b:
        if r['kind']=='row':
            c=[q for q in r['cells'] if q]; r['cells']=[c[0],c[1] if len(c)>1 else '']; assert len(c)<3,c
            r['cells'][0]=r['cells'][0].replace('(≤, ','(≤₁₀, ').replace('≤C, ','≤C₁₀, ').replace('≤ C incl','≤ C₁₀ incl').replace('≤ C, ','≤ C₁₀, '); fixrow(r)
b=B('chemical','s1')
print([r['cells'][0][:60] for r in b if '≤' in r['text']],[r['cells'][0][-60:] for r in b if '≤' in r['text']])
b=B('vaccination','s7'); i=[k for k,r in enumerate(b) if r['kind']=='row'][0]; b[i]={'kind':'row','head':True,'text':'','cells':['Consecutive number.','Name of Child.','Birth: Year.','Birth: Number of entry in register.','Date of certificate of postponement.','Signature of Registrar.']}; del b[i+1]; fixrow(b[i])
import hand; hand.union(LAWS)
pickle.dump((g,LAWS),open(T+'batch3.pkl','wb')); print(len(g),sum(len(LAWS[s][1]) for s in g)); print(list(ch.items())[:80])
