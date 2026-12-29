from mk import *
A=lambda x,**k:dict(x,**k)
# --- Limitation
I,N=load('88-0'); out=[]
for i,x in enumerate(I):
    if x['t']!='r': out.append(x); continue
    c=[q for q in x['cells']]
    if c[0].startswith('Description of'): 
        if i==179: out.append(A(x,t='h'))
        continue
    if not c[0] and not c[2] and c[1].startswith('Part'): out.append(H(c[1].replace('\n',' '))); continue
    c[1]=re.sub(r'\s*\.+$','',c[1])
    c[0]=re.sub(r'^(12\. .*?:−) \(a\)',r'\1\n(a)',c[0])
    out.append(A(x,cells=c))
def idx(s,k=0): return next(i for i,x in enumerate(out) if x['t']=='r' and x['cells'][k].startswith(s))
def fold(a,n):
    "rows a+1..a+n continue row a"
    for x in out[a+1:a+1+n]:
        assert x['t']=='r'
        for k in range(3):
            if x['cells'][k]: out[a]['cells'][k]+=('\n' if out[a]['cells'][k] else '')+x['cells'][k]
    del out[a+1:a+1+n]
i=idx('11. '); 
o=out[i+2]; assert o['text'].startswith('(2) [Omitted'); out[i+2]=dict(t='r',cells=[o['text'],'',''],page=3); fold(i,2)
fold(idx('12. '),2); fold(idx('132. '),4)
i=idx('182. '); j=idx('183. ')
r=out[i:j]; k=next(k for k,x in enumerate(r) if x['cells'][0].startswith('For the execution')); r[k]['cells'][0]='';r[k]['cells'][1]=''
r[1]['cells'][1]='' ; r[0]['cells'][1]='Three years; or, where a certified copy of the decree or order has been registered, six years'
fold(i,j-i-1); fold(idx('183. '),1)
last=out.pop(); assert 'SECOND SCHEDULE' in last['text']
for x in out:
    if x['t']=='p' and re.search('(SECOND|THIRD) DIVISION',x['text']): x['cen']=True
law('limitation-act-1908','Schedules',[('s1','Periods of limitation for suits, appeals and applications (First Schedule)',out,'Note by Lawsboi (not part of the Act): the periods are given exactly as in the official copy on bdlaws. That copy leaves the period blank for articles 15, 26, 57 and 58; articles 15 and 26 stand under Part IV (one year) and articles 57 and 58 under Part VI (three years). It also prints “Three days” for articles 180 and 181; other published copies give three years. Check these articles before relying on them.'),
 ('s2','Repealed (Second Schedule)',[P('THE SECOND SCHEDULE'),P('[Repealed by section 3 and Second Schedule of the Repealing and Amending Act, 1930 (Act No. VIII of 1930).]')],None)],N)
LAWS['limitation-act-1908'][1][1][2][0]['kind']='head'
# --- Labour
I,N=load('952-0')
nz=lambda L:[x for x in L if not(x['t']=='p' and re.fullmatch(r'[\]_ ]+',x['text']))]
hd=lambda a,b:H(a) if not b else H(a)
s1=[H('\x021001\x03[প্রথম তফসিল'),H('[ধারা ২(১-ক), (৬৭) এবং ধারা ১৫১ দ্রষ্টব্য]'),H('স্থায়ী আংশিক অক্ষমতা বলে বিবেচিত আঘাতের তালিকা')]
for x in I[2:127]:
    if x['t']=='p': continue
    c=x['cells']
    f=[q for q in c if q]
    if re.match(r'.* অংশ:$',c[0].strip()): s1.append(H(' '.join(f)))
    elif len(f)==1 and len(f[0])>120:
        s1+=[P(t) for t in f[0].split('\n')]
    elif len(f)==1: s1.append(H(f[0].replace('\n',' ')))
    elif x['t']=='h': s1.append(x) if not any(y['t']=='h' for y in s1) else None
    else: s1.append(x)
s2=[H('\x027001\x03[দ্বিতীয় তফসিল'),H('[ধারা ৮২ ও ৮৩ দ্রষ্টব্য]')]+nz(I[128:178])
s3=[H('\x029001\x03[তৃতীয় তফসিল'),H('[ধারা ১৫০ (৩) দ্রষ্টব্য]'),H('পেশাগত ব্যাধির তালিকা')]+[x for x in I[179:299]]
s4=[H('চতুর্থ তফসিল'),H('[ধারা ১৫০ (৮) দ্রষ্টব্য]'),H(I[300]['text']+' '+I[301]['text'])]+I[302:339]
s5=[H('পঞ্চম তফসিল'),H('[ধারা ১৫১ দ্রষ্টব্য]'),H('কতিপয় ক্ষেত্রে প্রদেয় ক্ষতিপূরণের পরিমাণ')]
c=I[340]['cells']; d=I[341]['cells']
s5+=[dict(t='h',cells=[c[1],c[2]+': '+d[2],c[2]+': '+d[3],c[4]],page=16),dict(t='h',cells=I[342]['cells'][1:],page=16),
 R('শ্রমিকের মাসিক মূল মজুরী যাহাই হউক না কেন','টাঃ \x0216001\x03[২,০০,০০০]','টাঃ \x0216002\x03[২,৫০,০০০]','অক্ষমতার মেয়াদকালের জন্য, অথবা এক বৎসর পর্যন্ত, যাহা কম হইবে, ক্ষতিপূরণ প্রদান করা হইবে।\n'+I[344]['text']+'\n'+I[345]['text'])]
law('labour-act-2006','তপশিল',[('s1','স্থায়ী অক্ষমতা বলিয়া গণ্য আঘাত ও ক্ষতির হার (প্রথম তফসিল)',s1,None),('s2','নোটিশ দানযোগ্য ব্যাধির তালিকা (দ্বিতীয় তফসিল)',s2,None),('s3','পেশাগত ব্যাধির তালিকা (তৃতীয় তফসিল)',s3,None),('s4','ক্ষতিপূরণের জন্য শ্রমিক বলিয়া গণ্য ব্যক্তিগণ (চতুর্থ তফসিল)',s4,None),('s5','প্রদেয় ক্ষতিপূরণের পরিমাণ (পঞ্চম তফসিল)',s5,None)],N)
# --- Constitution
def split(L,rx):
    o=[]
    for x in L:
        t=re.split(rx,x['text']) if x['t']=='p' else [None]
        o+= [A(x,text=q) for q in t] if len(t)>1 else [x]
    return o
def heads(t): return [H(q) for q in t]
I,N=load('367-0'); N={k:v for k,v in N.items()}
law1=split(I[1:25],r'(?<=\)\.) (?=The |And |\x02)|(?<=\)\]) (?=The )|(?<=\)\]\.) (?=The |\x02)|(?<=\)\] \.) (?=The |\x02)')
om=I[25]
i5=next(k for k,x in enumerate(I) if 'FIFTH SCHEDULE' in x['text']); i6=next(k for k,x in enumerate(I) if 'SIXTH SCHEDULE' in x['text']); i7=next(k for k,x in enumerate(I) if 'SEVENTH SCHEDULE' in x['text'])
def part(a,b): return [x if x['t']!='p' else A(x) for x in I[a:b]]
f5=part(i5,i6); f5[0]=H('\x0213001\x03[FIFTH SCHEDULE')
C1=[('s1','Laws effective notwithstanding other provisions (First Schedule)',heads(['FIRST SCHEDULE','[Article 47]','Laws effective notwithstanding other provisions'])+law1,None),
('s2','Election of President: omitted (Second Schedule)',[om],None),
('s3','Oaths and affirmations (Third Schedule)',heads(['THIRD SCHEDULE','[Article 148]'])+I[27:78],None),
('s4','Transitional and temporary provisions (Fourth Schedule)',heads(['FOURTH SCHEDULE','\x027001\x03[Article 150(1)]'])+I[79:i5],None),
('s5','Speech of 7 March 1971 (Fifth Schedule)',f5,None),('s6','Declaration of independence, 26 March 1971 (Sixth Schedule)',part(i6,i7),None),('s7','Proclamation of Independence (Seventh Schedule)',part(i7,len(I)),None)]
law('constitution-1972','Schedules',C1,N); con=I[i5:]
I,N=load('957-0')
i5=next(k for k,x in enumerate(I) if '[পঞ্চম তফসিল' in x['text']); i6=next(k for k,x in enumerate(I) if x['text'].startswith('ষষ্ঠ তফসিল')); i7=next(k for k,x in enumerate(I) if x['text'].startswith('সপ্তম তফসিল'))
ot=split(I[31:74],r' (?=“আমি,)|(?<=;) (?=আমি |এবং )')
law('constitution-1972-bangla','তপশিল',[('s1','অন্যান্য বিধান সত্ত্বেও কার্যকর আইন (প্রথম তফসিল)',heads(['প্রথম তফসিল','[৪৭ অনুচ্ছেদ]','অন্যান্য বিধান সত্ত্বেও কার্যকর আইন'])+I[1:29],None),
('s2','রাষ্ট্রপতি-নির্বাচন: বিলুপ্ত (দ্বিতীয় তফসিল)',[I[29]],None),
('s3','শপথ ও ঘোষণা (তৃতীয় তফসিল)',heads(['তৃতীয় তফসিল','[১৪৮ অনুচ্ছেদ]','শপথ ও ঘোষণা'])+ot,None),
('s4','ক্রান্তিকালীন ও অস্থায়ী বিধানাবলী (চতুর্থ তফসিল)',heads(['চতুর্থ তফসিল','\x027001\x03[১৫০(১) অনুচ্ছেদ]','ক্রান্তিকালীন ও অস্থায়ী বিধানাবলী'])+I[75:i5],None),
('s5','১৯৭১ সালের ৭ই মার্চের ভাষণ (পঞ্চম তফসিল)',I[i5:i6],None),('s6','স্বাধীনতার ঘোষণা, ২৬শে মার্চ ১৯৭১ (ষষ্ঠ তফসিল)',I[i6:i7],None),('s7','স্বাধীনতার ঘোষণাপত্র (সপ্তম তফসিল)',I[i7:],None)],N)
# --- Income tax
I,N=load('1429-0'); N['56001']=re.sub(r'^\s*১ ','',N.pop('?')).strip()
for x in I:
    f=lambda t:t.replace('―','“').replace('‖','”').replace('‗','‘').replace('“কর্মচারী‘','“কর্মচারী”').replace('“তহবিলের প্রবিধান’','“তহবিলের প্রবিধান”').replace('‘নির্দিষ্ট লিজিং কোম্পানি‘','‘নির্দিষ্ট লিজিং কোম্পানি’')
    if x['t']=='p': x['text']=f(x['text'])
    else: x['cells']=[f(c) for c in x['cells']]
for k in N: N[k]=N[k].replace('―','“').replace('‖','”')
g=lambda s:next(k for k,x in enumerate(I) if x['t']=='p' and re.sub(Z,'',x['text']).lstrip('[').startswith(s) and (x['cen'] or x['b']))
o='প্রথম,দ্বিতীয়,তৃতীয়,চতুর্থ,পঞ্চম,ষষ্ঠ,সপ্তম,অষ্টম'.split(','); at=[g(w+' তফসিল') for w in o]+[len(I)]
T=['আয়ের স্বপ্রণোদিত প্রদর্শন','অনুমোদিত তহবিলসমূহ','অবচয় ভাতা, নিঃশেষ ভাতা ও অ্যামর্টাইজেশন','বিমা ব্যবসার মুনাফা ও লাভ পরিগণনা','পেট্রোলিয়াম ও খনিজের মুনাফা পরিগণনা','কর অব্যাহতি, রেয়াত ও ক্রেডিট','বিশেষ করহার','বিশেষ বিধান']
def hs(L):
    r=[]
    for x in L:
        if x['t']=='p' and (x['cen'] or x['b']): r+=[A(x,text=t.strip()) for t in re.split(r'(?<=তফসিল) (?=[^\]])|(?= \[ধারা)|(?<=\]) (?=অংশ)|(?<=অংশ [১-৯]) ',x['text']) if t.strip()]
        else: r.append(x)
    return r
law('income-tax-act-2023','তপশিল',[(f's{n+1}',f'{T[n]} ({o[n]} তফসিল)',hs(nz(I[at[n]:at[n+1]])),None) for n in range(8)],N)
def each():
    for s in LAWS:
        for sec in LAWS[s][1]: yield s,sec
for s,sec in each():
    b=sec[2]; k=0
    while k+1<len(b):
        x,y=b[k],b[k+1]
        if x['kind']==y['kind']=='head' and re.search(r'(বঙ্গবন্ধু|সম্পর্কিত)$',x['text']): x['text']+=' '+y['text']; del b[k+1]
        k+=1
    for x in b:
        if x['kind']=='head' and ' = ' in x['text']: x['kind']='para'
        for a,c in (('judgment- debtor','judgment-debtor'),('th Dated 10 day of April','Dated 10th day of April'),('come th into effect from 26 day','come into effect from 26th day')):
            if x['kind']=='row': x['cells']=[q.replace(a,c) for q in x['cells']]
            x['text']=x['text'].replace(a,c)
        if x['text'].startswith('HISTORIC SPEECH'): x['kind']='head'
b=dict((sec[0],sec[2]) for s,sec in each() if s=='constitution-1972')
i=next(i for i,x in enumerate(b['s7']) if x['text'].startswith('MUJIBNAGAR')); m,w=b['s7'][i]['text'].split(' WHEREAS ',1)
b['s7'][i:i+1]=[dict(kind='head',text=m),dict(kind='para',text='WHEREAS '+w)]
if __name__=='__main__':
    import sys
    for s in LAWS: dump(s,int(sys.argv[1]) if len(sys.argv)>1 else 160)
