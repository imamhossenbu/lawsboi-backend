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

def new(a,part):
    import glob; f=glob.glob(T+f'pdf/{a}*~0.pdf'); assert len(f)==1,(a,f); s=f[0].split('/')[-1][:-6]; LAWS[s]=(part,[]); g.append(s); return s
MK=re.compile(r'^((?:\(?(?:[a-z]{1,2}|[ivx]+|\d{1,3}|[০-৯]{1,3}|[ক-হ])[.)।])|\*+)\s*(?=\S)')
def txt(s,rs,start=None,heads=None):
    """rs: [(page,y0,y1)] -> blocks; a new paragraph at a mark, or at an indented line after a finished sentence"""
    o=[];last=None; start=start and fixt(start); heads=heads and fixt(heads)
    for p,a,b in rs:
        W=[(y,r) for y,r in words(sp(s,p,a,b)) if ' '.join(t for _,_,t in r) not in('.',)]
        W=[(y,r) for y,r in W if not re.fullmatch(r'[_\s]+',' '.join(t for _,_,t in r))]
        if not W: continue
        L0=min(r[0][0] for y,r in W)
        for y,r in W:
            t=re.sub(r'\s+',' ',' '.join(c for _,_,c in r)).strip(); m=MK.match(t); x=r[0][0]
            if heads and re.match(heads,t): o.append(H(t)); last=None; continue
            if m or (start and re.match(start,t)) or last is None or (x>=L0+15 and abs(x-last)>4 and re.search(r'[.:;।?”"’]$',o[-1]['text'])):
                if m: k=m[1]; o.append(P(t[m.end():],k,'clause' if k[0]=='(' and not k[1:-1].isdigit() else 'para')); last=r[1][0] if len(r)>1 and r[0][2]==k else x+20
                else: o.append(P(t)); last=x if x>L0+60 else L0
            else: o[-1]['text']=eng.glue(o[-1]['text'],t)
    return o
import eng
def joinhead(b,n): 
    return b
# --- excises
s=go('excises'); E='excises-and-salt'
FN=['The First Schedule was substituted by First Schedule of the Finance Act, 2003 (Act No. XVII of 2003).','PART-I was omitted by section 2 of the Finance Act, 2004 (Act No. XVI of 2004).','PART II was substituted by section 2 of the Finance Act, 2011 (Act No. 12 of 2011).','The words, number, comma, symbol and bracket “Taka 50,000.00 (fifty thousand)” were substituted for the words, number, comma, symbol and bracket “Taka 40,000.00 (forty thousand)” by section 4 of অর্থ আইন, ২০২২ (২০২২ সনের ১৩ নং আইন) (With effect from 1st July 2022).','The words, number and bracket “Taka 700.00 (seven hundred)” were substituted for the words, number and bracket “Taka 300.00 (three hundred)” by section 2(a) of The Excises and Salt (Amendment) Act, 2026 (Act No. 76 of 2026) (With effect from 09th January, 2025).','The words, number and bracket “Taka 4000.00 (four thousand)” were substituted for the words, number and bracket “Taka 3000.00 (three thousand)” by section 2(b) of The Excises and Salt (Amendment) Act, 2026 (Act No. 76 of 2026) (With effect from 09th January, 2025).']
t=tab(E,[(1,243,410)],[0,145,382],start=2,pat=r'^\[Taka',up=6)+tab(E,[(2,85,325)],[0,145,382],start=2,pat=r'^\[Taka',up=8)
t=R([['Service Code','Description of Services','Statutory Rate'],['(1)','(2)','(3)']],2)+t
for y,n in zip(t[2:],(4,5,6)): y['notes']=[n]
print(*[y['cells'] for y in t],sep='\n')
a=[H('[FIRST SCHEDULE'),H('(See Section-3)'),H('[* * *]'),H('[PART-II'),H('SERVICES')]; a[0]['notes']=[1];a[2]['notes']=[2];a[3]['notes']=[3]
z=[H('SECOND SCHEDULE'),H('(See sections 6 and 8)'),H('PART A'),P('Excisable goods specified for the purposes of section 6-')]+R([['1. Tobacco\n2. Betel nuts\n3. Coffee','When supplied by a curer to a Wholesale dealer, whether directly or through a broker or commission agent.'],['4. Gold and silver products thereof','']],0)+[H('PART B'),P('Excisable goods apecified for the purposes of section 8-'),P('Tobacco','1.')]
setlaw(LAWS,s,[('Services and rates of duty (First Schedule)',a+t,FN),('Second Schedule',z,[]),('Third Schedule',sec(s,'s3')[2],[])])
# --- judges
s=go('judges-of-the-supreme-court-of-bangladesh-leave'); b=sec(s,'s1')[2]; k=[i for i,y in enumerate(b) if y['text'].startswith('দ্বিতীয়') or y['text'].startswith(fixt('দ্বিতীয়'))][0]
J=['বিচারক','আনুতোষিক (টাকা)','বাৎসরিক পেনশন (টাকা)']; r=lambda y:list(y['cells'])
c=[y for y in b[k:] if y['kind']=='row']
z=[H('দ্বিতীয় তপশিল'),H('[ধারা ১৭ দ্রষ্টব্য]'),H('অসাধারণ পেনশন এবং আনুতোষিক')]+R([J,r(c[1]),r(c[2])])+[H('পারিবারিক পেনশন এবং আনুতোষিক'),H('(ক) বিধবা (Widows)')]+R([J,r(c[4]),r(c[5])])+[H('(খ) সন্তান')]+R([['','সন্তান প্রতি বাৎসরিক পেনশন (টাকা)'],r(c[7]),r(c[8])])
print([y['cells'] for y in z if y.get('cells')])
setlaw(LAWS,s,[('পেনশন (প্রথম তপশিল)',b[:k],[]),('অসাধারণ ও পারিবারিক পেনশন এবং আনুতোষিক (দ্বিতীয় তপশিল)',z,[])])
# --- mosque
s=go('chattogram-shahi'); d1='৮৭৭ ৮৮১ ৮৭০ ৮৯৫ ৮৭৮ ৮৭৯ ৮৮০ ৮৮৪ ৮৮২ ৮৮৩ ৮৮৫ ৮৮৭ ৮৮৬ ৮৯২ ৮৯৩ ৮৬৩ ৮৬০ ৮৬১ ৮৬২ ৮৬৪ ৮৬৬ ৮৬৭ ৮৬৮ ৮৮৮ ৮৮৯ ৮৯০ ৮৬৯ ৮৯১ ৮৯৪ ৮৭৬'.split()
d2='২২৯ ২২৯ ২৩২ ২৪৭ ২৩৪ ২৩৪ ২৩৫ ২৩৭ ২৩৬ ২৩৬ ২৩৮ ২৪০ ২৩৯ ২৩৯ ২৩৯ ২২৫ ২২২ ২২৩ ২২৪ ২২৬ ২২৭ ২২৮ ২২৮ ২৪১ ২৪৩ ২৪৪ ২৩১ ২৪৭ ২৪৯ ২৩৩'.split()
d3='.৬৮০০ .০২৭৫ .৩৮৯৪ .১২৬৯ .০০৫০ .০১৬২ .০১৫০ .০২৫৬ .০৪৩৭ .০০৪৪ .০২৪৪ .০১৩১ .০১১২ .০০৩৭ .০৩০৬ .০৪৭০ .০৪২০ .০৪৬০ .০৮২৭ .০৫২৫ .০৪০৮ .০১৯৪ .২১৮৭ .০৩২৫ .০০৭৫ .০১৩১ .২৩১ .২৬৬২ .০০৯৪ .১১০০'.split()
assert len(d1)==len(d2)==len(d3)==30
q=[['ঠিকানা','দাগ নম্বর','পি. এস. খতিয়ান','জমির পরিমাণ'],['(১)','(২)','(৩)','(৪)']]+[['মৌজা-আন্দরকিল্লা\nথানা-কোতোয়ালী\nজেলা-চট্টগ্রাম' if i==0 else '',a_,b_,c_] for i,(a_,b_,c_) in enumerate(zip(d1,d2,d3))]+[['মোট :','','','২.৪২৭৬ একর (প্রায়)']]
setlaw(LAWS,s,[('তপশিল',[H('তপশিল'),H('[ধারা ২ (খ) দ্রষ্টব্য]')]+R(q,2),[])])
# --- insurance
s=go('bangladesh-insurance-nat'); b=sec(s,'s1')[2]; o=b[:2]; cur=None
for y in b[2:]:
    if y['kind']=='head': o.append(y); o+=R([['Serial No.','Name of Insurer.']])
    elif y.get('mark'): o+=R([[y['mark'],y['text']]],0)
    else: assert y['text'].startswith('Serial'),y
sec(s,'s1')[2][:]=o; print('INS',len([y for y in o if y['kind']=='row'])-4)
# --- hill tracts
C='chittagong-hill-tracts-'; Y4=['Year','Number','Short title']
s=new(C+'industrial','Schedule'); setlaw(LAWS,s,[('Schedule',[H('SCHEDULE')]+tab(s,[(1,197,645)],[0,165,240,318],pat=r'^\d{4}',hd=['Year.','Number.','Short title.','Modifications.']),[])])
s=go(C+'labour'); c=[0,170,240,318]; A4=['Year','Number','Short title','Amendments.']
t=tab(s,[(1,205,700),(2,146,690),(3,157,690),(4,157,740),(5,157,695),(6,157,715),(7,157,740),(8,157,745),(9,157,698)],c,pat=r'^\d{4}',hd=A4)+tab(s,[(10,115,556)],[0,160,226,308],pat=r'^\d{4}'); t2=tab(s,[(10,572,610)],[0,160,216,308],pat=r'^\d{4}',hd=A4)
for y in t:
    c3=y['cells'][3]; nn=([1] if '[Government]' in c3 else [])+([2] if '[***]' in c3 else [])+([3] if '[* * *] Standard' in c3 else [])
    if nn: y['notes']=nn
setlaw(LAWS,s,[('Schedule',[H('SCHEDULE'),H('(See section 2.)'),H('Central Acts.')]+t+[H('Bengal Act.')]+t2,['The word "Government" was substituted for the words "Provincial Government" by Article 8 of the Bangladesh (Adaptation of Existing Laws) Order, 1972 (President\'s Order No. 48 of 1972).','The word "Bengal" was omitted by Article 6 of the Bangladesh (Adaptation of Existing Laws) Order, 1972 (Presidents Order No. 48 of 1972).','The words "East Bengal" were omitted by Article 6 of the Bangladesh (Adaptation of Existing Laws) Order, 1972 (President\'s Order No. 48 of 1972).'])])
# --- carriers
s=go('carriers'); it=[]
for p,a_,b_ in ((1,100,720),(2,75,220)):
    for y,r_ in words(sp(s,p,a_,b_)):
        q=' '.join(c for _,_,c in r_)
        if re.match(r'(payment of money|not wrought|metals form|of itr)',q): it[-1]+=' '+q
        else: it.append(q)
print('CARR',it); setlaw(LAWS,s,[('Schedule',[H('SCHEDULE')]+[P(x) for x in it],[])])
# --- asian re
s=go('asian-re'); b=sec(s,'s2')[2]; setlaw(LAWS,s,[('Immunities and privileges accorded to the Asian Reinsurance Corporation (তফসিল)',sec(s,'s1')[2]+[H('Annex-B'),H('Immunities and privileges accorded to the Asian Reinsurance Corporation by the Governments of Member States.')]+b[3:],[])])
# --- rajshahi krishi
s=new('rajshahi-krishi','তফসিল')
D='.......................................'
setlaw(LAWS,s,[('বিশ্বস্ততা ও গোপনীয়তার ঘোষণাপত্র (তফসিল)',[H('তফসিল'),H('(ধারা ৩৪ দ্রষ্টব্য)'),H('বিশ্বস্ততা ও গোপনীয়তার ঘোষণাপত্র'),P('আমি, .................................. এতদ্দ্বারা ঘোষণা করিতেছি যে, আমি বিশ্বস্ততা ও সততা এবং দক্ষতা ও সামর্থ্য অনুসারে রাজশাহী কৃষি উন্নয়ন ব্যাংকের পরিচালক/কারিগরী উপদেষ্টা কমিটির সদস্য/নিরীক্ষক/উপদেষ্টা/কর্মকর্তা/কর্মচারী হিসাবে আমার পদের সহিত সম্পৃক্ত দায়িত্ব নির্বাহ ও পালন করিব।'),P('আমি আরও ঘোষণা করিতেছি যে, ব্যাংকের কার্যক্রম বা উহার ব্যবসা সংক্রান্ত তথ্য পাইতে আইনানুগভাবে অধিকারী নহে এইরূপ কোন ব্যক্তিকে কোন তথ্য প্রদান করিব না বা উহা প্রদানের সুযোগ প্রদান করিব না অথবা অনুরূপ কোন ব্যক্তিকে ব্যাংকের কার্যক্রম সংক্রান্ত বা ব্যাংকের অধিকারে বা দখলভুক্ত কোন বহি বা দলিলপত্র পরিদর্শন করিতে বা অধিগত করিবার ক্ষমতা প্রদান করিব না।'),P('স্বাক্ষর: '+D),P('নাম: '+D),P('পদবী: '+D),P('আমার সম্মুখে স্বাক্ষরিত'),P('স্বাক্ষর: '+D),P('নাম: '+D),P('পদবী: '+D),P('ঠিকানা: '+D)],[])])
# --- legal aid
s=go('legal-aid'); b=sec(s,'s1')[2]; b=[y for y in b if y['text'] not in('১','২','৩')]; f=[y['text'] for y in b[-3:]]; b=b[:-3]; b[0]['notes']=[1]
for y in b:
    m=re.match(r'^\[([০-৯])। ',y['text'])
    if m: y['notes']=[{'১':2,'৭':3,'৮':2,'৯':3}[m[1]]]
print('LA',f,[(y['text'][:20],y.get('notes')) for y in b]); setlaw(LAWS,s,[('তফসিল',b,f)])
# --- prisoners
s=go('prisoners'); F1=lambda a,r_,w,x,e:[H(a),H(r_),P('Court of ________'),P(w),P('The ________ day of ________'),P('A. B.'),P('(Countersigned) C.D.')]
u='________'
setlaw(LAWS,s,[('Order to produce a prisoner as a witness (The First Schedule)',F1('THE FIRST SCHEDULE','(See sections 35 and 37)',f'To the officer in charge of the {u} (state name of prison). You are hereby required to produce {u}, now a prisoner in {u}, under safe and sure conduct before the Court of {u} at {u} on the {u} day of {u} next by {u} of the clock in the forenoon of the same day, there to give evidence in a matter now pending before the said Court, and after the said {u} has then and there given his evidence before the said Court or the said Court has dispensed with his further attendance, cause him to be conveyed under safe and sure conduct back to the prison.',0,0),[]),
 ('Order to produce a prisoner to answer a charge (The Second Schedule)',F1('THE SECOND SCHEDULE','(See section 37)',f'To the officer in charge of the {u} (state name of prison). You are hereby required to produce {u}, now a prisoner in {u}, under safe and sure conduct before the Court of {u} at {u} on the {u} day of {u} next by {u} of the clock in the forenoon of the same day, there to answer a charge now pending before the said Court, and after such charge has been disposed of or the said Court has dispensed with his further attendance, cause him to be conveyed under safe and sure conduct back to the said prison.',0,0),[]),
 ('The Third Schedule',[H('THE THIRD SCHEDULE'),P('[Repealed by Section 3 and Schedule II of the Repealing and Amending Act, 1914 (Act No. X of 1914).]')],[])])
# --- printing presses
s=go('printing-p'); o='……………………………………'
setlaw(LAWS,s,[('Declaration of the Keeper of the Press (Form A)',[H('THE SCHEDULE'),H('FORM A'),H('(See section 4)'),H('Declaration of the Keeper of the Press'),P(f'I {o} (name), son of {o} residing at {o} do hereby declare that I have a press for printing at* {o}'),P('Give full description and address of the premises where the press may be situated.','*')],[]),
 ('Declaration of the Printer and/or Publisher of Newspaper (Form B)',[H('FORM B'),H('(See section 7)'),H('Declaration of the Printer and/or Publisher of Newspaper'),P(f'I {o} (name), son of {o} residing at {o} do hereby declare that I am the printer or publisher or printer and publisher of the newspaper entitled {o} appearing as (2) {o} in (3) {o} and printed or published or printed and published (1) at (4) {o}'),P('Strike out which is not applicable.','1.'),P('Here state the periodicity.','2.'),P('Here mention the language or languages.','3.'),P('Give full description and address of the premises where the printing or publication is conducted.','4.')],[]),
 ('Declaration of person who ceases to be Printer and/or Publisher (Form C)',[H('FORM C'),H('(See section 16)'),H('Declaration of person who ceases to be Printer and/or Publisher'),P(f'I {o} (name), son of {o} residing at {o} do hereby declare that I have ceased to be the printer or publisher or, the printer and the publisher (1) of the newspaper entitled {o} appearing as (2) {o} in (3) {o}'),P('Strike out which is not applicable.','1.'),P('Here state the periodicity.','2.'),P('Here mention the language or languages.','3.')],[])])
# --- control of goondas
s=go('control-of'); E='control-of'
G=['Short title','Sections','Maximum punishment']; n_=r'^\d+\. '
t=tab(E,[(1,450,575)],[0,237,348],start=1,pat=n_)+tab(E,[(2,168,560)],[0,188,326],start=1,pat=n_)+tab(E,[(3,185,460)],[0,190,322],start=1,pat=n_)+tab(E,[(3,467,530)],[0,190,322],start=1,pat=n_)
t+=R([['[3. মাদকদ্রব্য নিয়ন্ত্রণ আইন, ১৯৯০ (১৯৯০ সনের ২০ নং আইন)','','অন্যূন ২ বৎসর এবং অনূর্ধ্ব ১০ বৎসরের কারাদণ্ড].']],0); t2=tab(E,[(4,267,445)],[0,215,326],start=1,pat=n_)
for y in t: 
    if '[* *' in y['text']: y['notes']=[2]
t[-1]['notes']=[3]; m0=H('[* * *]'); m0['notes']=[1]; m1=H('[* * *]'); m1['notes']=[4]
setlaw(LAWS,s,[('The Schedule',[H('THE SCHEDULE'),H('(See section 18)'),m0]+R([G,['1','2','3']],2)+t+[m1]+R([G],1)+t2,['The words, sign and figure “Part I – Central Acts” were omitted by section 3 and the Second Schedule of the Bangladesh Laws (Revision and Declaration) Act, 1973 (Act No. VIII of 1973).','The word “Pakistan” was omitted by Article 6 of the Bangladesh (Adaptation of Existing Laws) Order, 1972 (President’s Order No. 48 of 1972).','Substituted by section 3 and the Second Schedule of the Bangladesh Laws (Revision and Declaration) Act, 1973 (Act No. VIII of 1973).','The words, sign and figure “Part II – Bengal Act” were omitted by section 3 and the Second Schedule of the Bangladesh Laws (Revision and Declaration) Act, 1973 (Act No. VIII of 1973).'])])
# --- medical practice
s=go('medical-practice'); E='medical-practice'; T1=['','Charge for','Taka']; KP=r'^\d[\d.,]*'
A=tab(E,[(1,377,612)],[0,272,370],start=2,pat=KP)+tab(E,[(2,138,175)],[0,295,435],start=2,pat=KP); D3=tab(E,[(2,219,242)],[0,294,434],start=2,pat=KP)
I4=tab(E,[(2,308,320)],[0,350,400],start=2,pat=KP); I4b=tab(E,[(2,337,618)],[0,350,400],start=2,pat=KP); I4c=tab(E,[(2,638,662)],[0,350,400],start=2,pat=KP)+tab(E,[(3,138,205)],[0,272,325],start=2,pat=KP)
I5=tab(E,[(3,232,662)],[0,272,307],start=2,pat=KP)+tab(E,[(4,138,665)],[0,340,375],start=2,pat=KP)+tab(E,[(5,138,665)],[0,268,302],start=2,pat=KP)+tab(E,[(6,138,320)],[0,340,375],start=2,pat=KP)
two=lambda X:R([[y['cells'][0],y['cells'][2]] for y in X],0); assert not any(y['cells'][1] for X in (I4,I4b,I4c,I5) for y in X)
b=sec(s,'s1')[2]; n0=sec(s,'s1')[3]
A_=[H('SCHEDULE A'),H('(See Section 3)'),b[2],H('II. MAXIMUM CHARGES FOR SURGICAL OPERATIONS')]+R([['Operation','Charge','Taka']])+A+[H('III. MAXIMUM CHARGES FOR DELIVERIES')]+R([['Delivery','Charge','Taka']])+D3+[H('IV. MAXIMUM FEES FOR ELECTROCARDIOGRAM AND RADIOLOGICAL EXAMINATIONS')]+R([['Examination','Taka']])+two(I4)+[H('Contrast : investigation')]+two(I4b)+[H('Investigations without contrast.')]+two(I4c)+[H('V. MAXIMUM FEES FOR LABORATORY INVESTIGATIONS')]+R([['Investigation','Taka']])+two(I5)
print('MED',len(I5)); x=[q for q in LAWS[s][1]]
LAWS[s]=(LAWS[s][0],[(q[0],'Maximum charges and fees (Schedule A)' if q[0]=='s1' else q[1],A_ if q[0]=='s1' else q[2],q[3],q[4]) for q in x])
k=[i for i,y in enumerate(sec(s,'s3')[2]) if 'STAFF' in y['text']][0]; sec(s,'s3')[2][k+1:]=tab(E,[(7,540,602)],[0,217,316],pat=r'^\d\.')
# --- animal diseases
s=go('animal-dis'); b=sec(s,'s1')[2]; q=re.split(r'(?<=\)),? (?=[\u0980-\u09ff])',b[3]['text']); assert ''.join(re.sub(r'\W','',x) for x in q)==re.sub(r'\W','',b[3]['text'])
Q=[]
for x in q:
    if Q and not re.search(r'[A-Za-z]',Q[-1]): Q[-1]+=' '+x
    else: Q.append(x)
b[3:]=[P(x.rstrip(' ,।')+(';' if i<len(Q)-1 else '।')) for i,x in enumerate(Q)]; print('AN',len(Q)); print(Q)
# --- water supply
s=new('water-supply','তফসিল'); setlaw(LAWS,s,[('তফসিল',[H('তফসিল'),H('(ধারা ৫০ দ্রষ্টব্য)')]+txt(s,[(1,330,650),(2,135,665)]),[])])
# --- brick
s=new('brick','তপশিল')
b1=txt(s,[(1,175,620),(2,100,140)],start=r'^(আবেদনকারীর|তারিখ|নাম|তদন্তকারী|সংশ্লিষ্ট|স্বাক্ষর|পদবি|সীল)',heads=r'^তদন্তকারী'); b2=txt(s,[(2,205,550)],start=r'^(স্বাক্ষর$|নাম-|প্রতিষ্ঠানের|তারিখ-|আমার সম্মুখে|সিনিয়র|ও$|নির্বাহী|জেলা-)',heads='^সত্যায়ন$'); b3=txt(s,[(3,193,650),(4,100,640),(5,100,350)],start=r'^(প্রাপকের|জাতীয়|ঠিকানা|আপনার|স্বাক্ষর-|জেলা প্রশাসক অথবা|জেলা-|সীল|\.\.\.\.+$)')
for y in b3: y['text']=y['text'].replace('4001','').replace('4002','').replace('কমপক্ষে (অর্ধ)','কমপক্ষে ১/২ (অর্ধ)').replace('  ',' ')
print('BRK',[y['text'] for y in b3 if 'অর্ধ' in y['text']])
h=[H('“তপশিল'),H('[ধারা ৯ (১) ও ৯ (৩) দ্রষ্টব্য]'),H('ফরম-ক'),H('ইট প্রস্তুতকরণের লাইসেন্সের জন্য আবেদন'),P('(ছবি)')]; h[0]['notes']=[1]
setlaw(LAWS,s,[('ইট প্রস্তুতকরণের লাইসেন্সের জন্য আবেদন (ফরম-ক)',h+b1+[H('অঙ্গীকার নামা')]+b2,['তপশিল ইট প্রস্তুত ও ভাটা স্থাপন (নিয়ন্ত্রণ) (সংশোধন) আইন, ২০১৯ (২০১৯ সনের ০১ নং আইন) এর ১৭ ধারাবলে সংযোজিত।']),('ইট প্রস্তুতকরণের লাইসেন্স (ফরম-খ)',[H('ফরম-খ'),P('(ছবি)'),H('জেলা প্রশাসকের কার্যালয়'),H('..................... জেলা'),H('ইট প্রস্তুতকরণের লাইসেন্স')]+b3,[])])
# --- taxation
s=go('bangladesh-taxation'); b=sec(s,'s1')[2]; k=[i for i,y in enumerate(b) if y['text'].startswith('The Excess Throughout')][0]; print([y['text'] for y in b[k:k+3]])
b[k:k+3]=[H('The Excess Profits Tax Act, 1940 (XV of 1940)'),P('Throughout the Act, for “Central Government” substitute “Government”.')]
o=[]
for y in b:
    y['text']=re.sub(r'^th (.*?\b26) day',r'\1th day',y['text']); y['text']=re.sub(r'^th (.*?\b25) day',r'\1th day',y['text'])
    q=re.split(r'(?<=[.”;,]) (?=Section \d+\w*\. ?[–.\-]|In the (?:Second|Third|Fourth|First) Schedule)',y['text']) if y['kind']!='head' else [y['text']]
    o.append({**y,'text':q[0]}); o+=[P(z) for z in q[1:]]
b[:]=o; print('TH',[y['text'][:200] for y in b if re.search(r'\bth\b',y['text'])])
b[0:3]=[b[0],b[1],H('The Income-tax Act, 1922 (XI of 1922)')]
for y in b: y['text']=y['text'].replace('comprised in th Bangladesh on the 25 day','comprised in Bangladesh on the 25th day')
# --- small repealed ones
s=new('official','Schedule'); setlaw(LAWS,s,[('The Schedule',[H('THE SCHEDULE'),P('[Repealed by section 2 and Schedule of the Repealing Act, 1927 (Act No. XII of 1927).]')],[])])
s=new('local-auth','Schedules'); L=txt(s,[(1,135,455)],start=r'^(\[The|The Trustees of the Port o)'); print('LOC',*[y['text'] for y in L],sep='\n   ')
setlaw(LAWS,s,[('Schedule I',[H('SCHEDULE I'),H('(See Section 6)')]+L,[]),('Schedule II',[H('SCHEDULE II'),P(re.sub(r'^SCHEDULE II\.\S* ','',' '.join(' '.join(c for _,_,c in r_) for y,r_ in words(sp(s,1,458,490)))))],[])])
# --- carriage of goods
s=new('carriage-of','Schedule'); b=txt(s,[(1,100,365),(2,80,530),(3,90,615),(4,90,535),(5,90,615),(6,90,528),(7,90,660),(8,95,400)],heads=r'^(ARTICLE [IVX]+|RULES RELATING.*|Definitions|Risks|Responsibilities and Liabilities\.?|Rights and Immunities|Surrender of Rights.*|Special Conditions|Limitations? (?:on|of) .*)$')
k=[i for i,y in enumerate(b) if y['text'].startswith('Surrender of')][0]; b[k]['text']+=' '+b.pop(k+1)['text']
setlaw(LAWS,s,[('Rules relating to Bills of Lading (Schedule)',[H('SCHEDULE')]+b,[])])
# --- flag (clean text from the other pdf that carries this order)
s=go('bangladesh-national-anthem'); WF='bangladesh-industrial-development'
song=[' '.join(c for _,_,c in r_) for y,r_ in words(sp(WF,1,222,380))]
f2=txt(WF,[(1,435,635),(2,138,280)],start=r'^(When the length|Procion)')
setlaw(LAWS,s,[('National Anthem (First Schedule)',[H('First Schedule'),H('(Article 2)')]+[P(x) for x in song],[]),('National Flag (Second Schedule)',[H('Second Schedule'),H('(Article 3)')]+f2,[]),('National Emblem (Third Schedule)',[H('Third Schedule'),H('(Article 4)'),P('National Emblem')],[])])
# --- two universities: appendix 1
s=go('engineering-and-tech'); U=['Syndicate.','Vice-Chancellor.','Other Heads of Offices/ Heads of Departments.']; MR=r'^\([ivx]+\)'
sec(s,'s2')[2][4:]=R([['Penalty']+U])+tab(s,[(24,586,665),(25,186,665)],[0,195,260,383],pat=MR)
for y in sec(s,'s2')[2]:
    if y.get('cells'):
        c=y['cells']=[c.replace('Technic al','Technical') for c in y['cells']]
        if c[0]=='(i) Censure': c[1]='Full powers'; c[2]='Full powers in respect '+c[2]
s=go('agricultural-university-ord'); sec(s,'s2')[2][4:]=R([['Penalty']+[u.rstrip('.') for u in U]])+tab(s,[(25,258,665)],[0,230,267,389],pat=MR)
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
FX=lambda t:t.replace(fixt('মলকুে-র'),fixt('মলকুণ্ডের')).replace('সংিপ্তি','সংক্ষিপ্ত')
for s_ in g:
    for i_,x in enumerate(LAWS[s_][1]):
        x=LAWS[s_][1][i_]=list(x); x_=x[1]
        if False: x[1]='The Schedule' if 'The Schedule' in x_ else 'Schedule'
        for y in x[2]:
            y['text']=FX(y['text']).replace('প্রস্ত্তত','প্রস্তুত').replace('Mustard .','Mustard.')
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
pickle.dump((g,LAWS),open(T+'batch5.pkl','wb')); print(len(g))
