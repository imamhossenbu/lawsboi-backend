# ======== part 2
u='________'
for x in LAWS[g[-1]][1][:1]:
    for y in x[2]:
        if y.get('cells'): y['cells'][1]=re.sub('^('+fx('.*? নার্সিং কলেজ')+') ',r'\1\n',y['cells'][1])
# --- christian marriage
s=go('christian-marr')
NM=['Names','Condition','Rank or profession','Age','Dwelling place','Length of residence','Church, chapel or place of worship in which the marriage is to be solemnized','District in which the other party resides, when the parties dwell in different districts']
JM=[['James Smith.','Widower.','Carpenter.','Of full age.','16, Clive Street.','23 days.','Free Church of Scotland Church, Calcutta.',''],['Martha Green.','Spinster.','....','Minor.','20, Hastings Street.','More than a month.','','']]
IT=lambda a:P(f'[The italics in {a} schedule are to be filled up, as the case may be, and the blank division thereof is only to be filled up when one of the parties lives in another district.]')
RG=lambda n,a,b:[H(n)]
def reg(b):
    return R([['Number','When Married (Day / Month / Year)','Names of Parties: Christian Name','Names of Parties: Surname','Age','Condition','Rank or Profession','Residence at the time of marriage','Father’s name and surname'],['1','','James','White','26 Years','Widower','Carpenter','Agra','William White'],['','','Martha','Duncan','17 Years','Spinster','....','Agra','John Duncan']])+[P(f'Married in the {u}'),P('This marriage was solemnized between us { James White, Martha Duncan } In the presence of us { Jhon Smith. Jhon Green. }')]
setlaw(LAWS,s,[('Notice of Marriage (Schedule I)',[H('SCHEDULE I'),H('(See sections 12 and 38)'),H('NOTICE OF MARRIAGE'),P(f'To {u} a Minister [or Registrar] of {u}'),P('I hereby give you notice that a marriage is intended to be had, within three calendar months from the date hereof, between me and the other party herein named and described (that is to say):–')]+R([NM]+JM)+[P(f'Witness my hands, this {u} day of {u} seventy-two.'),P('(Signed) JAMES SMITH'),IT('this')],[]),
 ('Certificate of Receipt of Notice (Schedule II)',[H('SCHEDULE II'),H('(See sections 24 and 50)'),H('CERTIFICATE OF RECEIPT OF NOTICE'),P(f'I, {u} do hereby certify that, on the {u} day of {u}, notice was duly entered in my Marriage Notice Book of the marriage intended between the parties therein named and described, delivered under the hand of {u} one of the parties (that is to say): –')]+R([NM]+JM)+[P('and that the declaration, or oath required by section 17 or 41 of the Christian Marriage Act, 1872 has been duly made by the side (James Smith).'),P(f'Date of notice entered {u}'),P(f'Date of certificate given {u}'),P('The issue of this certificate has not been prohibited by any person authorized to forbid the issue thereof.'),P(f'Witness my hand, this {u} day of {u} seventy-two.'),P('(Signed)'),P(f'This certificate will be void, unless the marriage is solemnized on or before the {u} day of {u}'),IT('the')],[]),
 ('Form of Register of Marriages (Schedule III)',[H('SCHEDULE III'),H('(See sections 28 and 31)'),H('FORM OF REGISTER OF MARRIAGES'),H('Quarterly Returns of MARRIAGES for'),P(f'The Archdeaconry of {u}'),P(f'I, {u}, Registrar of the Archdeaconry of {u} do hereby certify that the annexed are correct copies of the originals and Official Quarterly Returns of Marriage within the Archdeaconry of {u} as made and transmitted to me for the quarter commencing the {u} day of {u} ending the {u} day of {u} in the year of Our Lord {u}'),P('[Signature of Registrar]'),P(f'Registrar of the Archdeaconry of {u}'),H(f'MARRIAGES solemnized at {u}')]+R([['When Married: Year','When Married: Month','When Married: Day','Names of Parties: Christian','Names of Parties: Surname','Age','Condition','Rank or profession','Residence at the time of marriage','Father’s name and surname','By banns or license','Signatures of the parties','Signatures of two or more Witnesses present','Signature of the person solemnizing the marriage']]),[]),
 ('Marriage Register-Book and Certificate of Marriage (Schedule IV)',[H('SCHEDULE IV'),H('(See sections 32 and 54)'),H('MARRIAGE REGISTER-BOOK')]+reg(0)+[H('CERTIFICATE OF MARRIAGE')]+reg(1),[]),
 ('Schedule V',[H('SCHEDULE V'),P('[Repealed by section 2 and Schedule of the Repealing Act, 1938 (Act No. I of 1938).]')],[])])
# --- succession
s=go('succession-act'); K=[['Direct line','Degree']]
kin=[['Relative','Degree'],['Great Grandfather\'s Father','4'],['Great Grandfather','3'],['Grandfather','2'],['Father','1'],['THE PERSON WHOSE RELATIVES ARE TO BE RECKONED','—'],['Son','1'],['Grandson','2'],['Great Grandson','']]
c_=[[['Great Great Uncle (from Great Grandfather\'s Father)','5']],[['Great Uncle (from Great Grandfather)','4'],['Great Uncle\'s son','5'],['Second Cousin','6']],[['Uncle (from Grandfather)','3'],['Cousin-german','4'],['Son of the Cousin-german','5'],['Grandson of the Cousin-german','']],[['Brother (from Father)','2'],['Nephew','3'],['Son of the Nephew of Brother\'s Grandson','']]]
hd3=[H('SCHEDULE I'),H('(See section 28)'),H('TABLE OF CONSANGUINITY'),H('Ascending and descending line')]
b1=hd3+R(kin)
for t,x in zip(('Line of the Great Grandfather\'s Father','Line of the Great Grandfather','Line of the Grandfather','Line of the Father'),c_): b1+=[H(t)]+R([['Relative','Degree']]+x)
D1=['Serial No.','Name of debtor.']; ds='Description and date of instrument, if any, by which the debt is secured.'
def SC(w): return [H('Debts')]+R([D1+[f'Amount of debt, including interest, on date of application for {w}',ds]])+[H('Securities')]+R([['Serial No.','Description: Distinguishing number or letter of security','Description: Name, title or class of security','Description: Amount or par value of security',f'Market-value of security on date of application for {w}.']])
b8=[H('SCHEDULE VIII'),H('(See section 377)'),H('FORMS OF CERTIFICATE AND EXTENDED CERTIFICATE'),P(f'In the Court of {u}'),P('To A. B.'),P(f'Whereas you applied on the {u} day of {u} for a certificate under Part X of the Succession Act, 1925, in respect of the following debts and securities, namely:−')]+SC('certificate')+[P('This certificate is accordingly granted to you and empowers you to collect those debts [and] [to receive] [interest] [dividends] [on] [to negotiate] [to transfer] [those securities].'),P(f'Dated this {u} day of {u}.'),P('District Judge'),H('Extended certificate'),P(f'In the Court of {u}'),P(f'On the application of A. B. made to me on the {u} day of {u}, I hereby extend this certificate to the following debts and securities, namely:−')]+SC('extension')+[P('This extension empowers A. B. to collect those debts [and] [to receive] [interest] [dividends] [on] [to negotiate] [to transfer] [those securities].'),P(f'Dated this {u} day of {u}.'),P('District Judge.')]
b8=[y for y in b8 if y['text']!='Extended certificate']
q=[(x[1],x[2],x[3]) for x in LAWS[s][1]]; q[0]=(q[0][0],b1,[]); q[7]=('Forms of Certificate and Extended Certificate (Schedule VIII)',b8,[]); q.append(('Schedule IX',[H('SCHEDULE IX'),P('[Repealed by section 2 and Schedule of the Repealing Act, 1927 (Act No. XII of 1927).]')],[]))
setlaw(LAWS,s,q)
# --- apbn
s=go('apbn'); b=sec(s,'s1')[2]; print('APBN',[y['text'][-60:] for y in b[-3:]]); b[-1:]=[P('বিশেষ আর্মড পুলিশ ব্যাটালিয়ন আদালত/ সংক্ষিপ্ত আর্মড পুলিশ ব্যাটালিয়ন আদালত')]
# --- ordinances kept alive
for a in ('giving-effect-to-certain-ordinances-promulgated-between-24','giving-effect-to-certain-ordinances-promulgated-between-15'):
    s=go(a); b=sec(s,'s1')[2]; o=[]
    for y in b:
        t=y['text']; 
        if re.search(r'\S \[\*\*\*\]$',t): o.append({**y,'text':t[:-5].strip(),'notes':[]}); o.append({**P('[***]'),'notes':y.get('notes',[])}); o[-2].pop('notes'); print('GE split',t[-60:],y.get('notes'))
        else: o.append(y)
    b[:]=o
# --- nationalised enterprises
s=go('bangladesh-industrial-enterprises-nat')
for x in LAWS[s][1]:
    o=[]
    for y in x[2]:
        m=re.match(r'(.*\S)\s*(১।)\s*(.*)$',y['text'],re.S) if y['kind']=='clause' else None
        if m: o.append({**y,'text':m[1]}); o.append(P(m[3],m[2]))
        else: o.append(y)
    n=0
    for y in o:
        if y['kind']=='clause': n=0
        elif re.match('[০-৯]+।$',y.get('mark') or ''):
            n+=1; v=int(y['mark'][:-1].translate(str.maketrans('০১২৩৪৫৬৭৮৯','0123456789'))); assert v==n,(x[0],n,y)
    x[2][:]=o
x=[list(q) for q in LAWS[s][1]]; x[2][1]='বাংলাদেশ চিনি ও খাদ্য শিল্প কর্পোরেশনের অধীন শিল্প প্রতিষ্ঠানসমূহ (তৃতীয় তপশিল)'; x[3][1]='বাংলাদেশ ইস্পাত ও প্রকৌশল কর্পোরেশনের অধীন শিল্প প্রতিষ্ঠানসমূহ (চতুর্থ তপশিল)'
x[3][2][1]=H(x[3][2][1]['text']); LAWS[s]=(LAWS[s][0],x)
# --- bank companies
s=go('bank-company'); E='bank-company'; b2=sec(s,'s1')[2]; MQ=re.compile(r'^(\([ক-হঅ-ঐ]\)|[০-৯]+।)\s*')
def colm(p,lo,hi,y0,y1,o):
    for y,r in words(rsp(E,p)):
        if not y0<=y<=y1: continue
        t=' '.join(fx(c) for a,_,c in r if lo<=a<hi and not re.fullmatch(r'\s*[0-9০-৯]\s*',fx(c)) and '\x02' not in c and '\x02' not in fx(c)).strip()
        if not t: continue
        m=MQ.match(t)
        if t.startswith((fx('অগ্রিম সংক্রান্ত'),)): o.append(H(t))
        elif m: o.append(P(t[m.end():],m[1],'clause' if m[1][0]=='(' else 'para'))
        elif t.startswith((fx('মোট'),fx('স্থায়ী আমানত'),fx('সঞ্চয়ী'),fx('চলতি হিসাব ঘ'),fx('তথ্যাবলী'),fx('উপযোজন'),fx('(যাহা বাদ'),fx('(যোগ করুন)'),fx('(অনাদায়'))): o.append(P(t))
        else: o[-1]['text']=eng.glue(o[-1]['text'],t)
L_=[];R_=[]
for p,y0 in ((1,205),(2,130),(3,130),(4,130)): colm(p,-60,175 if p==1 else 200,y0,600,L_); colm(p,200,460,y0,600,R_)
def tk(o,t,n):
    k=[y for y in o if y['text'].startswith(fx(t))]; assert len(k)==1,(t,len(k)); k[0]['text']=re.sub(r'\s*:?\s*-?$','',k[0]['text'])+f' (টীকা {n}) :-'
tk(L_,'মূলধন','১'); tk(L_,'অন্যান্য দায়','২'); tk(L_,'ঘটনা সাপেক্ষ','৩')
k=[y for y in R_ if y['text'].startswith(fx('বিনিয়োগ'))][0]; k['text']=k['text'].replace(fx('বিনিয়োগ'),fx('বিনিয়োগ (টীকা ৪)'),1)
for t,n in (('অংগনসহ ইমারত-','৬'),('রৌপ্যসহ অন্যান্য সম্পদ-','৭')): k=[y for y in R_ if y['text'].startswith(fx(t))]; assert len(k)==1,t; k[0]['text']=k[0]['text'].replace(fx(t),fx(t[:-1])+f' (টীকা {n})',1)
k=[y for y in R_ if fx('সূত্রে অর্জিত-') in y['text']][0]; k['text']=k['text'].replace(fx('অর্জিত-'),fx('অর্জিত')+' (টীকা ৮)')
E1=[];E2=[]; colm(7,-70,200,212,430,E1); colm(7,250,500,212,370,E2)
tn=txt(s,[(5,125,700),(6,130,630)]); gi=txt(s,[(6,632,700)])
pv=P(' '.join(fx(c) for y,r in words(rsp(E,7)) if 455<y<465 for _,_,c in r))
setlaw(LAWS,s,[('ব্যালেন্স-শীট ও লাভ-ক্ষতির হিসাবের ফরম (প্রথম তফসিল)',[H('প্রথম তফসিল'),H('(ধারা ৩৮ দ্রষ্টব্য)'),H('ফরম ক'),H('ব্যালেন্স-শীট ফরম'),H('মূলধন ও দায় (টাকা)')]+L_+[H('সম্পত্তি ও সম্পদ (টাকা)')]+R_+[H('টীকা')]+[y for y in tn if fx(y['text'])!=fx('টীকা')]+gi+[H('ফরম-খ'),H('লাভ-ক্ষতির হিসাবের ফরম'),H('........... তারিখে সমাপ্ত বৎসরের লাভ ক্ষতির হিসাব'),H('ব্যয়')]+E1+[P('মোট .................'),H('আয়')]+E2+[P('মোট ..........................'),pv],[]),(sec(s,'s1')[1],b2,[])])
# --- upazila parishad
s=go('upazila-p'); b=sec(s,'s1')[2]; rows=[]
for p in range(1,21):
    for y,r in words(sp('upazila-p',p)):
        c=[re.sub('\x02\\d*\x03','',fx(t)).strip() for _,_,t in r]; j=' '.join(c)
        if c[0].startswith(fx('ক্রমিক')) or (p==1 and (y<235 or y>640)): continue
        m=re.match(r'^(?:([০-৯]{2}) )?(?:([^০-৯]+?) )?([০-৯]+।.*)$',j)
        if not m: print('UPZ?',p,round(y),j[:80]); continue
        if m[1]: rows.append([m[1],m[2],m[3]])
        else:
            assert not m[2] or fx(m[2])==rows[-1][1],(m[2],rows[-1][:2]); rows[-1][2]+='\n'+m[3]
nu=[int(q.translate(str.maketrans('০১২৩৪৫৬৭৮৯','0123456789'))) for r in rows for q in re.findall(r'(?m)^([০-৯]+)।',r[2])]; print('UPZ',len(rows),len(nu),[(a,c) for a,c in zip(nu,nu[1:]) if c!=a+1])
b[3:]=R([['ক্রমিক নং','জেলার নাম','উপজেলার নাম']]+rows)
b=sec(s,'s3')[2]; X3=[0,168,276]
t=ctab('upazila-p',[(23,232,345),(24,160,420),(24,430,470),(25,125,460),(26,125,280)],X3,start=0,pat=r'^(?:[০-৯]+।|\[[০-৯]+।|১২$)',up=3)
for y in t: y['cells'][2]=re.sub(r' (?=\[?\([২৩৪]\) )','\n',re.sub('\x02\\d*\x03','',fx(y['cells'][2])))
H3=lambda:R([['ক্রমিক নং','মন্ত্রণালয়/বিভাগের নাম','উপজেলা পরিষদের নিকট ন্যস্তকৃত সরকারের বিষয় অথবা দপ্তর']])
N=lambda n:sorted(set(n)); up=fx('[উপজেলা]')
for y in t:
    j=' '.join(y['cells']); nn=[]
    for a,k_ in ((up,2),(fx('[মৎস্য'),3),(fx('[প্রকৌশলী]'),5),(fx('[সহকারী'),6),(fx('[(৩)'),7),('[৬।',4),('[১১।',8)):
        if fx(a) in j: nn.append(k_)
    if nn: y['notes']=nn
print('UPZ3',[(y['cells'][0],y.get('notes')) for y in t])
nt=list(sec(s,'s3')[3]); nt.insert(3,'ক্রমিক ৬ উপজেলা পরিষদ (সংশোধন) আইন, ২০১১ (২০১১ সনের ২১ নং আইন) এর ২২(ঘ) ধারাবলে প্রতিস্থাপিত।'); print('N6?',[fx(' '.join(c for _,_,c in r)) for y,r in words(sp('upazila-p',23,645,680))])
b[2]=H(b[2]['text']); b[2]['notes']=[1]; b[3:]=H3()+t; q=[list(x) for x in LAWS[s][1]]; q[2][3]=nt; q[2][1]='উপজেলা পরিষদের নিকট হস্তান্তরিত প্রতিষ্ঠান ও কর্মের তালিকা (তৃতীয় তফসিল)'
z=q[3][2]; z[2]=H(z[2]['text']+' '+z.pop(3)['text']); q[3][1]='উপজেলা পরিষদ কর্তৃক আরোপনীয় কর, রেইট, টোল, ফিস এবং অন্যান্য সূত্র হইতে প্রাপ্ত আয় (চতুর্থ তফসিল)'
for y in q[1][2]: y['text']=y['text'].replace('বাস্ত বায়ন','বাস্তবায়ন').replace(fx('বাস্ত বায়ন'),fx('বাস্তবায়ন'))
LAWS[s]=(LAWS[s][0],q)
# --- city corporations
s=go('local-government-city'); q=LAWS[s][1]; b=sec(s,'s1')[2]; o=[]
for y in b:
    t=fx(y['text']); 
    if t.startswith(fx('চট্টগ্রাম সিটি কর্পোরেশন নিম্ন')): o+=[H('চট্টগ্রাম সিটি কর্পোরেশন'),P(t[len(fx('চট্টগ্রাম সিটি কর্পোরেশন ')):])]; continue
    if t==fx('২১৬।'): o[-1]['text']+=' '+t; continue
    pp=re.split(' (?=(?:'+fx('পূর্বে')+'|'+fx('পশ্চিমে')+'):)',t)
    for i,z in enumerate(pp):
        ll=re.split(r'(?<=[০-৯।]) (?=[^,।:০-৯]{3,18} - '+fx('জে')+')',z)
        o.append({**y,'text':ll[0]} if i==0 else P(ll[0])); o+=[P(w) for w in ll[1:]]
b[:]=o
b=sec(s,'s3')[2]; o=[]
SPL=[('১. জনস্বাস্থ্য','স্বাস্থ্য ব্যবস্থার দায়িত্ব'),('৮. পানি সরবরাহ ও পানি নিষ্কাশন প্রণালী','পানি সরবরাহ'),('১১. খাদ্য ও পানীয় দ্রব্যাদি','খাদ্য ও পানীয় দ্রব্যাদি সংক্রান্ত'),('২০. জননিরাপত্তা','অগ্নিনির্বাপণ'),('২৪. গাছ, পার্ক, উদ্যান ও বন','বৃক্ষ রোপণ')]
for y in b:
    t=fx(y['text']); mk=y.get('mark') or ''; mm=re.match(r'^([০-৯]+)\. ?([০-৯]+)\.?$',mk)
    hit=[p for p in SPL if t==fx(' '.join(p))]
    if hit: o+=[H(hit[0][0]),H(hit[0][1])]; SPL.remove(hit[0]); continue
    if y['kind']=='head' and t==fx('কর্পোরেশন—'): o.append(P(t)); continue
    if re.fullmatch(r'[০-৯]+\.',mk) and len(t)<30: o.append(H(mk+' '+t)); continue
    m=re.match('('+fx('কসাইখানা')+'|'+fx('পুকুর ও নিম্নাঞ্চল')+') (.*)',t,re.S)
    if m: o+=[H(mk+' '+m[1]),P(m[2])]; continue
    if t.startswith('১৯ ২ '): o.append({**y,'kind':'para','mark':'[১৯.২.','text':t[5:].rstrip().rstrip(']')+']','notes':[1]}); continue
    if mm: y['mark']=f'{mm[1]}.{mm[2]}.'
    o.append(y)
b[:]=o; assert not SPL,SPL
AM=lambda a,n,v:f'ক্রমিক {a} স্থানীয় সরকার (সিটি কর্পোরেশন) (সংশোধন) আইন, ২০২৬ (২০২৬ সনের ৬১ নং আইন) এর {n} ধারাবলে {v}।'
q=[list(x) for x in q]; q[2][3]=[AM('১৯.২','৭','প্রতিস্থাপিত')]; q[4][3]=[AM('(৬০ক)','৮','সন্নিবেশিত')]; q[5][3]=[AM('(১৯ক)','৯','সন্নিবেশিত')]
k=[i for i,y in enumerate(q[4][2]) if y['text'].startswith('৬০ক')][0]; q[4][2][k]=P('লাইসেন্স এবং নিবন্ধন ব্যতীত ই-রিক্সা চালানো, অনুমোদিত গতিসীমার অতিরিক্ত গতিতে চালানো, অতিরিক্ত যাত্রী বহন, অননুমোদিত ব্যাটারি ব্যবহার, মোটর বা কাঠামো পরিবর্তন, নিষিদ্ধ এলাকায় চালানো, বিপজ্জনকভাবে চালানো, যাত্রী ব্যতীত মালামাল পরিবহন, সিগন্যাল অমান্য করা অথবা দুর্ঘটনার পর পালাইয়া যাওয়া।]','[(৬০ক)','para',[1])
k=[i for i,y in enumerate(q[5][2]) if y['text'].startswith('১৯ক')][0]; q[5][2][k]=P('শ্লথগতির সাধারণ যানবাহন চলাচল নিয়ন্ত্রণ ও ব্যবস্থাপনা, ই-রিক্সা নকশা ও প্রযুক্তিগত বৈশিষ্ট্য, নির্ধারিত স্থানে ই-রিক্সায় ব্যবহৃত ব্যাটারি রিচার্জকরণ, ই-রিক্সায় ব্যবহৃত ব্যাটারি পরিবেশ বান্ধব পদ্ধতিতে বিনষ্ট বা পুনর্ব্যবহারযোগ্য করা, কর্পোরেশনের অনুমোদিত অঞ্চল বা স্থানে ই-রিক্সা চলাচল সীমিতকরণ এবং বাস চলাচলের রুটে ই-রিক্সা নিষিদ্ধকরণ।]','[(১৯ক)','para',[1])
LAWS[s]=(LAWS[s][0],q)
# --- sylhet agricultural university
s=go('sylhet-agri'); b=sec(s,'s1')[2]; TX=lambda i:b[i]['text']
def mg(i,*js):
    for j in js: b[i]['text']+=' '+b[j]['text']; b[j]['text']='\0'
assert TX(2).rstrip().endswith(fx('সংজ্ঞা')) and TX(40)==fx('বিভাগ') and TX(147).startswith(fx('পরিচালক (বহি'))
ins={}
b[2]['text']=re.sub(r'\s*'+fx('সংজ্ঞা')+r'\s*$','',TX(2)); ins[2]='সংজ্ঞা'; mg(5,6)
m=re.match('('+fx('পাঠক্রম কমিটি')+r') (৩।) (.*)',TX(24),re.S); ins[24]=m[1]; b[24].update(text=m[3],mark=m[2])
b[37].update(mark='(ঘ)',kind='clause'); b[36]['text']='\0'; mg(37,38); mg(42,43); mg(86,87); mg(124,125); mg(132,133); mg(135,136); mg(138,139)
b[109]['text']=TX(109).replace(fx('প্রস্তাব সম্মানসূচক ডিগ্রী একাডেমিক'),fx('প্রস্তাব একাডেমিক')); ins[109]='সম্মানসূচক ডিগ্রী'
b[126]['text']=TX(126).replace(fx('কর্মকর্তাগণ অন্যান্য কর্মকর্তাগণের অধ্যাদেশ'),fx('কর্মকর্তাগণ অধ্যাদেশ')).replace(fx('ন্যাস্ত কর্তব্য কর্তব্য'),fx('ন্যাস্ত কর্তব্য')); ins[126]='অন্যান্য কর্মকর্তাগণের কর্তব্য'
b[127]['text']=TX(127).replace(fx('কাউন্সিল শিক্ষাক্রম বিশ্ব'),fx('কাউন্সিল বিশ্ব')); ins[127]='শিক্ষাক্রম'
m=re.match('.*?(১৮।) (.*)',TX(141),re.S); b[141].update(mark=m[1],text=m[2].replace(fx(' পরামর্শ ও'),'')); b[143]['text']='\0'; mg(141,142,144); ins[141]='পরিচালক (ছাত্র পরামর্শ ও নির্দেশনা)'
b[147]['text']=fx('পরিচালক (বহিরাঙ্গন কার্যক্রম)'); b[149]['text']='\0'; mg(148,150)
m=re.match('('+fx('প্রভোস্ট')+r') (২৩।) (.*)',TX(161),re.S); ins[161]=m[1]; b[161].update(text=m[3],mark=m[2])
pt=[i for i in range(len(b)) if fx('তবে শর্ত থাকে যে') in TX(i)[5:] or fx('আরও শর্ত থাকে যে') in TX(i)[5:]]
o=[]
for i,y in enumerate(b):
    if i in ins: o.append(H(ins[i]))
    if y['text']=='\0': continue
    for a_,b_ in (('পর্যব্তে গণ','পর্যবেক্ষণ'),('শ্তি গকগণের','শিক্ষকগণের'),('শ্লৃখলা','শৃঙ্খলা'),('নিষ্ঙ্ত্তিতে','নিষ্পত্তিতে'),('গুরম্নত্ব','গুরুত্ব')): y['text']=y['text'].replace(a_,b_).replace(fx(a_),fx(b_))
    pp=re.split(r'(?<=[ঃ:]) (?=(?:'+fx('তবে')+'|'+fx('আরও')+') '+fx('শর্ত থাকে যে')+')',y['text']); o.append({**y,'text':pp[0]}); o+=[P(z) for z in pp[1:]]
b[:]=o; print('SYL order',113)
# --- open university
s=go('bangladesh-open'); b=sec(s,'s1')[2]; k=[i for i,y in enumerate(b) if y['text'].startswith(fx('সাক্ষী'))][0]; dt='........................'
b[k:]=[H('সাক্ষী'),P(dt,'১।'),P(dt,'২।'),P('তারিখ : '+dt),P(dt),P('মনোনয়নকারীর স্বাক্ষর'),P('নাম : '+dt),P('পদবী : '+dt),P('বিভাগ : '+dt),P('তারিখ : '+dt),P('বাংলাদেশ উন্মুক্ত বিশ্ববিদ্যালয়ের আদেশক্রমে রেজিস্ট্রার, বাংলাদেশ উন্মুক্ত বিশ্ববিদ্যালয়।'),P('বিভাগীয় প্রধানের স্বাক্ষর '+dt),P('তারিখ : '+dt),H('(অফিস ব্যবহারের জন্য)'),P(f'অদ্য {dt} তারিখে জনাব/জনাবা {dt} (পদবী) {dt} এর বাংলাদেশ উন্মুক্ত বিশ্ববিদ্যালয় প্রথম সংবিধির ২৬ অনুচ্ছেদের অধীন মনোনয়ন ফরম গ্রহণ করা হইল।'),P('রেজিস্ট্রার, বাংলাদেশ উন্মুক্ত বিশ্ববিদ্যালয়।'),P('তারিখ : '+dt)]
for y in b: y['text']=y['text'].replace(fx('বিশ্বদ্যিালয়'),fx('বিশ্ববিদ্যালয়'))
# --- omitted schedule
s=new('bangladesh-employees-welfare','তফসিল'); w=P('[***]'); w['notes']=[1]
setlaw(LAWS,s,[('তফসিল',[H('তফসিল'),w],['তফসিল বাংলাদেশ কর্মচারী কল্যাণ বোর্ড (সংশোধন) আইন, ২০১৮ (২০১৮ সনের ৪৩ নং আইন) এর ১৪ ধারাবলে বিলুপ্ত।'])])
