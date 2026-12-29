from s1 import *; from hand import *; import hand
exec(open('b2run.py').read().split("VOC=")[1].join(["VOC=",""]).split("nj=0")[0])
def tab(s,pgs,xs,pat=r'\S',start=0,heads=None,up=4,hd=None):
    """pgs: [(page,y0,y1)]; rows without anything in the start column go on with the row before"""
    o=[]
    for p,a,b in pgs:
        r=grid(s,p,xs,a,b,start=start,pat=pat,heads=heads,up=up)
        if o and r and not r[0][start] and not(heads and any(re.search(heads,c) for c in r[0])): o[-1]=[(x+' '+y).strip() for x,y in zip(o[-1],r[0])]; r=r[1:]
        o+=r
    o=[[re.sub(r'(?:^|\s)\.{2,}(?=\s|$)|\s…\.?(?=\s|$)','',c).strip() for c in r] for r in o]
    return R(([hd] if hd else [])+o,1 if hd else 0)
def sec(s,n): return [x for x in LAWS[s][1] if x[0]==n][0]
def rep(s,n,a,b,new):
    x=sec(s,n)[2]; i=[k for k,y in enumerate(x) if a in y['text']][0]; j=[k for k,y in enumerate(x) if k>i and b in y['text']][0] if b else len(x)
    x[i:j]=new
def go(a):
    s=[r[0] for r in json.load(open(T+'fin.json')) if r[0].startswith(a)]; assert len(s)==1,(a,s); prep(s[0]); g.append(s[0]); return s[0]
g=[]
# --- EPZ labour act
s=go('bangladesh-epz'); E='bangladesh-epz'
HD=r'^(?:কাটিয়া ফেলার ঘটনা|অন্যান্য জখম|ডান বা বাম|\((?:মধ্যম|অনামিকা|অন্য আংগুল|বৃদ্ধাংগুলি ছাড়া))'
HD=fixt(HD)
t1=tab(E,[(1,250,700),(2,145,700),(3,145,700),(4,145,700)],[0,160,430],pat='^[০-৯]+।',heads=HD,hd=['ক্রমিক নং','জখমের বর্ণনা','উপার্জন ক্ষমতা হানির শতাংশ'])
HC=['ক্রমিক নং','পেশাগত ব্যাধি','চাকরি']; X3=[0,160,320]; N='^[০-৯]+।'
_p=tab(E,[(7,192,700)],X3,pat=N); _q=tab(E,[(8,160,700),(9,133,700)],X3,pat=N)
t3=R([HC,['','ক-অংশ','']],1)+_p+R([['','খ-অংশ','']],0)+_q
for y in t3:
    c=y['cells']
    if c[0]=='১২।': j=' '.join(c[1:]); k=j.index('পরিণাম।')+7
    elif c[0]=='১৩।': j=' '.join(c[1:]); k=j.index('সংক্রমণ।')+8
    else: continue
    j=re.sub(' (?=ুখে)|(?<=ব) (?=স্তু)','',j); c[1],c[2]=j[:k].strip(),j[k:].strip(); y['text']=' | '.join(c); print('SPLIT',c)
b=sec(s,'s1')[2]; L1=[H('প্রথম তপশিল'),H('[ধারা ২(২), (৫৩) এবং ধারা ৭৪ দ্রষ্টব্য]'),H('স্থায়ী আংশিক অক্ষমতা সৃষ্টিকারী বলিয়া গণ্য জখমের তালিকা')]+t1
d=' '.join(((y.get('mark')or'')+' '+y['text']).strip() for y in sec(s,'s2')[2][3:[k for k,y in enumerate(sec(s,'s2')[2]) if fixt(y['text']).replace(' ','').startswith(fixt('তৃতীয়তপশিল'))][0]])
d=re.sub('ব স্তু','বস্তু',d); d=d.replace('হেলোজেন স্','হেলোজেনস্').replace('তেজি ষ্ক্রয়','তেজিষ্ক্রয়').replace(fixt('তেজি ষ্ক্রয়'),fixt('তেজিষ্ক্রয়')).replace('এ্যাসবেসটসি স্','এ্যাসবেসটসিস্'); d=re.sub('অ্যান থ্রাক্স','অ্যানথ্রাক্স',d)
q=re.split(r'(?:^| )(?=[০-৯]+। )',d); L2=[H('দ্বিতীয় তফসিল'),H('[ধারা ৯২ এর দফা (ক) দ্রষ্টব্য]'),H('নোটিশ দানযোগ্য ব্যাধির তালিকা')]+[P(x.split(' ',1)[1].strip(),x.split(' ',1)[0]) for x in q if x.strip()]
L3=[H('তৃতীয় তপশিল'),H('[ধারা ৭৩ দ্রষ্টব্য]'),H('পেশাগত ব্যাধির তালিকা')]+t3
I4='''(১) কোন লিফ্‌ট, অথবা বাষ্পীয় শক্তি অথবা যান্ত্রিক শক্তি অথবা বিদ্যুৎ শক্তি চালিত কোন গাড়ি চালনা বা রক্ষণাবেক্ষণের কাজে নিয়োজিত আছেন;
(২) এমন কোন বাড়ি-ঘর বা আঙ্গিনায় নিযুক্ত আছেন যেখানে পাঁচ বা ততোধিক ব্যক্তি কোন উৎপাদন প্রক্রিয়ায় অথবা উৎপাদন প্রক্রিয়ার সহিত সংশ্লিষ্ট অথবা উহার আনুষঙ্গিক উৎপাদিত জিনিষ সংক্রান্ত কোন কাজে নিয়োজিত আছেন, এবং যাহাতে বাষ্পীয়, পানীয় বা অন্য কোন যান্ত্রিক বা বৈদ্যুতিক শক্তির ব্যবহার হয়, কিন্তু উৎপাদন প্রক্রিয়া চলে না-এরূপ কোন স্থানে বা কক্ষে কেবলমাত্র কেরানী হিসাবে নিযুক্ত কোন ব্যক্তি ইহার অন্তর্ভুক্ত হইবেন না;
(৩) অন্যূন পাঁচ জন ব্যক্তি নিযুক্ত আছেন-এরূপ কোন বাড়ি-ঘর বা আঙ্গিনায় ব্যবহার, বহন অথবা বিক্রির জন্য কোন দ্রব্য বা দ্রব্যাংশ প্রস্তুতকরণ, পরিবর্তনকরণ, মেরামতকরণ, অলংকরণ, সম্পূর্ণকরণ, অথবা অন্য কোনভাবে ইহাকে ব্যবহার উপযোগীকরণের কোন কাজে নিয়োজিত আছেন;
(৪) অন্যূন দশ জন ব্যক্তি নিযুক্ত আছেন এরূপ কোন বাড়ি-ঘর বা আঙ্গিনায় কোন বিস্ফোরক দ্রব্য উৎপাদন বা নাড়াচাড়ার কাজে নিয়োজিত আছেন;
(৫) সম্পূর্ণ বা আংশিকভাবে বাষ্পীয়, অথবা অন্য কোন যান্ত্রিক বা বৈদ্যুতিক শক্তি দ্বারা চালিত, কোন জাহাজ বা নৌযানে বা উহা দ্বারা টানিয়া নেওয়া হয় এরূপ কোন জাহাজ বা নৌযান মাস্টার, নাবিক বা অন্য কোনভাবে নিয়োজিত আছেন;
(৬) কোন ভবন বা কাঠামো নির্মাণ, মেরামত অথবা ভাংগিয়া ফেলার কাজে নিয়োজিত আছেন;
(৭) বৈদ্যুতিক লাইন বা ক্যাব্‌ল্‌ বা উহার জন্য খুঁটি স্থাপন, মেরামত, রক্ষণাবেক্ষণ অথবা নামাইয়া ফেলার কাজে নিয়োজিত আছেন;
(৮) কোন রজ্জুপথ, ক্যানেল পাইপ লাইন অথবা পয়ঃপ্রণালী নির্মাণ, বা ক্রিয়াকর্মে বা মেরামত অথবা ভাংগিয়া ফেলার কাজে নিয়োজিত আছেন;
(৯) পণ্য গুদামজাত করা হয় এবং অন্যূন দশ ব্যক্তি নিযুক্তি আছেন এরূপ কোন গুদাম ঘর বা অন্য কোন জায়গায় বা উহার সীমানায় অথবা অন্যূন একশত ব্যক্তি নিযুক্ত আছেন এরূপ কোন বাজার বা উহার সীমানায় পণ্য নাড়া-চাড়া বা পরিবহনের কাজে নিয়োজিত আছেন;
(১০) রেডিয়াম বা এক্স-রে যন্ত্রপাতি চালনা বা নাড়া-চাড়া করিতে হয় অথবা তেজষ্ক্রিয় উপাদানের সংস্পর্শে আসিতে হয় এরূপ কোন কাজে নিয়োজিত আছেন;
(১১) কোন ড্রাইভার, ক্লীনার এবং পাহারা টহলদারীর কাজে নিয়োজিত আছেন।'''.split('\n')
raw=' '.join(t for y,r in words(sp(E,10,180,660)) for _,_,t in r); cn=lambda t:collections.Counter(re.sub('[\\W\u09cd\u200c\u200d\u09bc]','',fixt(t))); print('EPZ4 diff',cn(' '.join(I4))-cn(raw),cn(raw)-cn(' '.join(I4)))
L4=[H('চতুর্থ তপশিল'),H('[ধারা ৭৩(৮) দ্রষ্টব্য]'),H('ধারা ৭৩(৮) বিধান সাপেক্ষে শ্রমিকের সংজ্ঞায় অন্তর্ভুক্ত ব্যক্তিগণের তালিকা :'),P('কোন ব্যক্তি যিনি—')]+[P(x.split(' ',1)[1],x.split(' ',1)[0]) for x in I4]
L5=[H('পঞ্চম তপশিল'),H('[ধারা ৭৪ দ্রষ্টব্য]'),H('ধারা ৭৪ ও অষ্টম অধ্যায়ের উদ্দেশ্য পূরণকল্পে কতিপয় ক্ষেত্রে প্রদেয় ক্ষতিপূরণের পরিমাণ')]+R([['জখম প্রাপ্ত শ্রমিক বা কর্মচারীর মাসিক মজুরি বা বেতন স্তর','ক্ষতিপূরণের পরিমাণ: মৃত্যুজনিত কারণে','ক্ষতিপূরণের পরিমাণ: স্থায়ী সম্পূর্ণ অক্ষমতার কারণে','অস্থায়ী অক্ষমতার কারণে মাসিক অর্থ হিসাবে প্রদত্ত ক্ষতিপূরণের পরিমাণ।'],['১','২','৩','৪'],['শ্রমিক বা কর্মচারীর মাসিক মূল মজুরি যাহাই হউক না কেন','টাঃ ২,০০,০০০','টাঃ ২,৫০,০০০','অক্ষমতার মেয়াদকালের জন্য, অথবা ১ (এক) বৎসর পর্যন্ত, যাহা কম হইবে, ক্ষতিপূরণ প্রদান করা হইবে।\nউক্তরূপ ক্ষতিপূরণ প্রথম দুই মাসের জন্য সম্পূর্ণ মাসিক মজুরি বা বেতন, পরবর্তী দুই মাসের জন্য মাসিক মজুরি বা বেতনের দুই-তৃতীয়াংশ এবং তৎপরবর্তী মাসগুলির জন্য মাসিক মজুরি বা বেতনের অর্ধেক হারে প্রদান করা হইবে।\nদীর্ঘকাল স্থায়ী পেশাগত ব্যাধির ক্ষেত্রে অক্ষমতার জন্য ক্ষতিপূরণ মাসিক মজুরি বা বেতনের অর্ধেক হারে অক্ষমতার মেয়াদকালে প্রদান করা হইবে, তবে এই মেয়াদ কোন ক্ষেত্রেই ২ (দুই) বৎসরের অধিক হইবে না।']],2)
setlaw(LAWS,s,[('স্থায়ী আংশিক অক্ষমতা সৃষ্টিকারী জখমের তালিকা (প্রথম তপশিল)',L1,[]),('নোটিশ দানযোগ্য ব্যাধির তালিকা (দ্বিতীয় তফসিল)',L2,[]),('পেশাগত ব্যাধির তালিকা (তৃতীয় তপশিল)',L3,[]),('ধারা ৭৩(৮) এর বিধান সাপেক্ষে শ্রমিকের সংজ্ঞায় অন্তর্ভুক্ত ব্যক্তিগণের তালিকা (চতুর্থ তপশিল)',L4,[]),('কতিপয় ক্ষেত্রে প্রদেয় ক্ষতিপূরণের পরিমাণ (পঞ্চম তপশিল)',L5,[])])
# --- embankment
s=go('embankment'); E='embankment'
rep(s,'s2','Year. 1',None,R([['Year.','Number.','Short title.'],['1','2','3'],['','','Bengal Acts.']],2)+tab(E,[(3,480,520)],[0,300,350]))
rep(s,'s3','Year. 1',None,R([['Year.','Number.','Short title.','Extent of Repeal.'],['1','2','3','4']],2)+tab(E,[(4,215,500)],[0,170,205,380],pat=r'^\d{4}',heads=r'Acts?\.$(?<=Bengal Acts\.)|^Assam Act\.$|^East Bengal Ordinance\.$'))
# --- agricultural pests
s=go('agricultural-pests'); E='agricultural-pests'
AB=r'^\([b-d]\) '
rep(s,'s1','Sl. Name.',None,tab(E,[(1,180,620),(2,120,620),(3,82,262)],[0,118,293,352],pat=r'^\d+\.',heads=AB,up=9,hd=['Sl. No.','Name.','Host.','Common name or disease.']))
rep(s,'s2','Sl. Scien',None,tab(E,[(3,365,620)]+[(p,110,620) for p in (4,5,6)]+[(7,110,205)],[0,115,217,315,413],pat=r'^\d+\.',heads=AB,hd=['Sl. No.','Scientific name.','Family and order.','Common name (in English).','Host Plants.']))
rep(s,'s3','Sl. Scien',None,tab(E,[(7,315,515)],[0,115,250,332,416],pat=r'^\d+\.',hd=['Sl. No.','Scientific name.','Family.','Common name.','Host.']))
_h=['Sl. No.','Name of diseases.','Organism causing the diseases.']; _x=[0,115,288]
sec(s,'s4')[2][3:]=[H('Diseases of Silk Worms.')]+tab(E,[(8,200,395)],_x,pat=r'^\d+\.',hd=_h)+[H('Diseases of Mulberry.')]+tab(E,[(8,415,500)],_x,pat=r'^\d+\.',hd=_h)
# --- police officers
s=go('police-officers'); E='police-officers'
rep(s,'s1','Inspector Inspector-General',None,tab(E,[(1,183,420)],[0,232,342],pat=r'^\(\d\)'))
# --- post office
s=go('post-office'); n0=sec(s,'s1')[3]
rows=[]
for y,w in words(sp('post-office',1,168,575)):
    t=' '.join(c for a,b,c in w if a<370); v=' '.join(c for a,b,c in w if a>=425); rows.append((y,t,v))
T1=[];cur=''
groups=[('Letters-','For every 10 grams or fraction thereof','2.00 Taka'),('Postcards-','Single','1.00 ”'),('','Reply','2.00 ”'),('Business Reply Envelops','For every 10 grams or fraction thereof','2.00 ”'),('Business Reply Cards-','Business Reply Cards','1.00 ”'),('Book packets including printed matters-','For the first 50 grams or fraction thereof','1.00 ”'),('','For every additional 25 grams or fraction thereof in excess of 50 grams','25 Poisa'),('Pattern and sample packets-','For the first 50 grams or fraction thereof','1.00 Taka'),('','For every additional 25 grams or fraction thereof in excess of 50 grms','50 Poisa'),('Registered Newspapers (Single Copy)-','For a weight not exceeding 100 grams','15 ”'),('','For a weight exceeding 100 grams but not exceeding 200 grams','30 ”'),('','For every additional 200 grams or fraction thereof','15 ”'),('Registered Newspapers Packets (More than one copy of the same issue)-','For a weight not exceeding 100 grams','15 ”'),('','For every additional 50 grams or fraction thereof in excess of 100 grams','15 ”'),('Blind Literature Packets-','Not exceeding 8 Kilograms or any lower limit that may be prescribed by the Director-General','Free'),('Parcels-','For every 400 grams or fraction thereof','4.00 Taka'),('Air Parcels-','For every 400 grams or fraction thereof','5.00 ”'),('Inland Aerogramme-','Inland Aerogramme','2.00 ”]')]
assert re.sub(r'\W','',''.join(t for _,t,v in rows))==re.sub(r'\W','',''.join(a+b for a,b,c in groups)); assert [v for _,t,v in rows if v]==[c for a,b,c in groups]
x=sec(s,'s1')[2]; tail=[y for y in x if 'SECOND SCH' in y['text']][0]['text']; tail=tail[tail.index('THE SECOND'):]; print('TAIL',tail)
rep(s,'s1','Letters-',None,R([list(c) for c in groups],0)+[P(tail)])
# --- petroleum
s=go('petroleum'); E='petroleum'
rep(s,'s1','Nomenclature in',None,tab(E,[(1,238,415)],[0,272],hd=['Nomenclature in common use in Bangladesh.','Nomenclature in common use internationally by the Oil Industry and as used in Platts’ Oilgram/Daily Reporting Service.']))
# --- banks
s=go('bangladesh-banks'); E='bangladesh-banks'
rep(s,'s1','Existing Bank',None,R([['Existing Bank','New Bank'],['Column 1','Column 2']]+[
 ['The National Bank of Pakistan\nThe Bank of Bahawalpur Ltd.\nThe Premier Bank Ltd.','Sonali Bank'],['The Habib Bank Ltd.\nThe Commerce Bank Ltd.','Agrani Bank'],['The United Bank Ltd.\nThe Union Bank Ltd.','Janata Bank'],['The Muslim Commercial Bank Ltd.\nThe Standard Bank Ltd.\nThe Australiasia Bank Ltd.','Rupali Bank'],['The Eastern Mercantile Bank Ltd.','Pubali Bank'],['The Eastern Banking Corporation Ltd.','Uttara Bank]']],2))
# --- unani
s=go('bangladesh-unani'); E='bangladesh-unani'
rep(s,'s1','Sl. Unani','PART B',tab(E,[(1,244,400)],[0,158,272,360],pat=r'^\d+\.',hd=['Sl. No.','Name of the Institution.','Location.','Unani/Ayurvedic.']))
# --- red crescent
s=go('bangladesh-red-cres'); E='bangladesh-red-cres'
rep(s,'s2','Share of Pak',None,tab(E,[(2,325,425)],[0,370],pat=r'^\d\.',hd=['Name of the Fund.','Share of Pakistan Red Cross Society as on 30th June, 1948.']))
# --- metropolitan police
s=go('khulna-metropolitan-police'); E='khulna-metropolitan-police'
rep(s,'s3','1 2 3 4',None,tab(E,[(2,214,632)],[0,155,218,292],pat=r'^\d+$',hd=['SL No.','No. and year','Short title','Amendments']))
s=go('chittagong-metropolitan-police'); E='chittagong-metropolitan-police'
rep(s,'s3','1 2 3 4',None,tab(E,[(2,200,680),(3,170,680),(4,172,665)],[0,146,214,305],pat=r'^\d+\.?$',hd=['Sl. No.','No. and year.','Short title.','Amendments.']))
# --- hill tracts
C='chittagong-hill-tracts-'; Y4=['Year','Number','Short title']
s=go(C+'laws-no'); rep(s,'s1','Year Number',None,tab(s,[(1,130,330)],[0,155,205,292],pat=r'^\d{4}',hd=Y4+['Modification.']))
s=go(C+'tariff'); rep(s,'s1','Year Number',None,tab(s,[(1,200,440)],[0,170,244,345],pat=r'^\d{4}',hd=Y4+['Amendment.']))
rep(s,'s2','Year Number',None,tab(s,[(1,540,585)],[0,170,244,330],pat=r'^\d{4}',hd=Y4+['Extent of Application.']))
s=go(C+'laws-regulation-1942'); sec(s,'s1')[2][2:]=[H('Central Act.'),P('.......'),H('Bengal Acts.')]+R([['Ben. Act II of 1889','The Private Fisheries Protection Act, 1889.','.......'],['Ben. Act V of 1932','The Elephants Preservation (Bengal Amendment) Act, 1932.',''],['Ben. Act VIII of 1932','The Bengal Rhinoceros Preservation Act, 1932.','']],0)
for y,w in words(sp(s,1,165,240)): print(y,[c for c in w])
s=go(C+'laws-regulation-1952'); sec(s,'s1')[3].pop()
t1=tab(s,[(1,186,262)],[0,175,244,310],pat=r'^\d{3}',hd=Y4+['Amendments.']); t2=tab(s,[(1,311,705),(2,130,485)],[0,175,244,320],pat=r'^\d{4}',hd=Y4+['Amendments.'])
t2b=tab(s,[(2,514,690),(3,132,700)],[0,175,244,320],pat=r'^\d{4}'); t2[-1]['cells'][3]+=' '+t2b[0]['cells'][3]; t2[-1]['text']=' | '.join(t2[-1]['cells'])
t1[1]['notes']=[1]; t2[1]['notes']=[2]; sec(s,'s1')[2][1:]=[H('Central Act.')]+t1+[H('Bengal Act.')]+t2
BR=re.compile(r'(?<!section)(?<!sections)(?<!Sections)(?<!clause)(?<!Clause)(?<!clauses)(?<!items)(?<!or)(?<!\),)(?<!\) and) (?=(?:“?\([0-9]{1,2}[A-Za-z]*\)|\([a-f]\)|\([ivx]{1,5}\)|\([কখগঘঙ]\)) )|(?<=[.;,-]) (?=\d\. In (?:sub-)?section|\d\. Sub-section|\d\. In clause)')
for s in g:
    for x in LAWS[s][1]:
        for y in x[2]:
            if y.get('cells'): y['cells']=[BR.sub('\n',c) if len(c)>110 and not re.search(r'In (?:sub-)?section \S+ \([0-9a-z]',c[:0]) else c for c in y['cells']]
# notes that sat on replaced text
for s_,n_,k_,q_ in (('bangladesh-banks','s1',None,1),):pass
bad=[]
for s in g:
    for x in LAWS[s][1]:
        used={n for y in x[2] for n in y.get('notes',[])}
        if len(used)!=len(x[3] or []): bad.append((s,x[0],sorted(used),x[3]))
        for y in x[2]:
            y['text']=glue(fixt(y['text']))
            if y.get('cells'): y['cells']=[glue(fixt(c)).replace(fixt('তেজি ষ্ক্রয়'),fixt('তেজিষ্ক্রয়')).replace('ব স্তু','বস্তু').replace('আংগুল )','আংগুল)') for c in y['cells']]; y['text']=' | '.join(c.replace('\n',' ') for c in y['cells'] if c)
for s_ in g:
    for i_,x in enumerate(LAWS[s_][1]):
        x=LAWS[s_][1][i_]=list(x); x_=x[1]
        if s_.startswith(('bangladesh-banks','chittagong-hill-tracts-laws-regulation')): x[1]='The Schedule' if 'The Schedule' in x_ else 'Schedule'
        for y in x[2]:
            y['text']=y['text'].replace('প্রস্ত্তত','প্রস্তুত').replace('Mustard .','Mustard.')
            if y.get('cells'): y['cells']=[c.replace('প্রস্ত্তত','প্রস্তুত').replace('Mustard .','Mustard.') for c in y['cells']]
def FX2(t):
    t=re.sub('\x02\\d*\x03','',t)
    for a,b in (('after the th 27 day of','after the 27th day of'),('after st the 1 day of','after the 1st day of'),('shall bepaid','shall be paid'),('কমপক্ষে  (অর্ধ)','কমপক্ষে ১/২ (অর্ধ)'),('কমপক্ষে (অর্ধ)','কমপক্ষে ১/২ (অর্ধ)'),(fixt('শেশ্লষ্মায়'),fixt('শ্লেষ্মায়'))): t=t.replace(a,b)
    return t.strip()
for s_ in g:
    for x in LAWS[s_][1]:
        for y in x[2]:
            y['text']=FX2(y['text'])
            if y.get('cells'): y['cells']=[FX2(c) for c in y['cells']]
print('NOTES',*bad,sep='\n')
pickle.dump((g,LAWS),open(T+'batch4n.pkl','wb')); print(len(g))
