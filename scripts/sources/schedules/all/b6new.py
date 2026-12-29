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

import rt,med
from rot import rsp
from gr import doc as gr_doc, sp, words
def ctab(s,pgs,xs,**k):
    """tab() with the drawn runs cut at the column edges"""
    rt.CUT[:]=[(x-2,0,9999) for x in xs[1:]]
    try: return tab(s,pgs,xs,**k)
    finally: rt.CUT[:]=[]
def RT(s,p,i=0,nh=0,drop=0): return R(rt.flat1(s,p,i)[drop:],nh)
def merge(b,i,*js,sep=' '):
    for j in js: b[i]['text']=eng.glue(b[i]['text'],b[j]['text']); b[j]['text']='\0'
def sweep(b): b[:]=[y for y in b if y['text']!='\0']
# --- rehabilitation council
s=go('bangladesh-rehab'); E='bangladesh-rehab'; hd=lambda n,t:[H(n+' তপশিল'),H('[ধারা ২(৩) দ্রষ্টব্য]'),H(t)]
N4=['প্রথম','দ্বিতীয়','তৃতীয়','চতুর্থ','পঞ্চম','ষষ্ঠ']; T4=['শিক্ষাগত যোগ্যতার মান (রিহ্যাবিলিটেশন প্রাকটিশনার)','শিক্ষাগত যোগ্যতার মান (টেকনোলজিস্ট)','শিক্ষাগত যোগ্যতার মান (টেকনিশিয়ান)','ডিগ্রি প্রদানকারী শিক্ষা প্রতিষ্ঠানের নাম','ডিপ্লোমা প্রদানকারী শিক্ষা প্রতিষ্ঠানের নাম','সার্টিফিকেট কোর্স পরিচালনাকারী শিক্ষা প্রতিষ্ঠানের নাম']
out=[]
for i in range(6):
    r=rt.flat1(E,i+1,0)
    if i==0: r=[['','ধরনভিত্তিক প্রাকটিশনারের নাম']+r[0][2:],['','(১)']+r[1][2:]]+r[2:]
    out.append((T4[i]+' ('+N4[i]+' তপশিল)',hd(N4[i],T4[i])+R(r,2),[]))
out.append(('রিহ্যাবিলিটেশন সেবা ইউনিট ও সেন্টারের নাম (সপ্তম তপশিল)',[H('সপ্তম তপশিল'),H('[ধারা ২(৩) দ্রষ্টব্য]'),H('(ক) রিহ্যাবিলিটেশন সেবা ইউনিটের নাম')]+RT(E,6,1,2)+[H('(খ) রিহ্যাবিলিটেশন সেবা সেন্টারের নাম (৫০ শয্যাবিশিষ্ট বা ততোধিক শয্যাবিশিষ্ট)')]+RT(E,7,0,2),[]))
setlaw(LAWS,s,out)
# --- technical board
s=go('bangladesh-technical-ed'); E='bangladesh-technical-ed'; b=sec(s,'s1')[2]; k=[i for i,y in enumerate(b) if y['kind']=='row'][0]; print('TECH',[y['text'] for y in b[:k]])
r=rt.flat1(E,1,0)
for p in range(2,7):
    for x in rt.flat1(E,p,0)[1:]:
        if x[0]: r.append(x)
        else: r[-1]=[(a+' '+c).strip() for a,c in zip(r[-1],x)]
print('TECH rows',[x[0] for x in r])
setlaw(LAWS,s,[('কোর্সের নাম, মেয়াদ ও ভর্তির যোগ্যতা (তপশিল ১)',b[:k]+R(r,1),[]),('জাতীয় কারিগরি ও বৃত্তিমূলক যোগ্যতা কাঠামো (তপশিল ২)',[H('তপশিল ২'),H('[ধারা ২ (৫) দ্রষ্টব্য]'),H('জাতীয় কারিগরি ও বৃত্তিমূলক যোগ্যতা কাঠামো')]+RT(E,7,0,1)+[P('উপরোক্ত কাঠামো অনুযায়ী বোর্ড প্রশিক্ষণার্থীর সক্ষমতা যাচাই ও সনদায়ন করবে।')],[])])
# --- madrasah board
s=go('bangladesh-madrasah'); E='bangladesh-madrasah'; b=sec(s,'s2')[2]; k=[i for i,y in enumerate(b) if y['kind']=='row'][0]; print('MAD',[y['text'] for y in b[:k]])
r=rt.flat1(E,9,0)
for p in (10,11,12):
    for x in rt.flat1(E,p,0)[1:]:
        if any(x[:4]): r.append(x)
        else: r[-1][4]+='\n'+x[4]
for x in r[2:]:
    j=x[0]+' '+x[1]; m=re.match(r'([০-৯]।)\s*(.*)',j); x[0],x[1]=m[1],m[2].replace('শ্রেণি —','শ্রেণি—')
    x[4]=re.sub(r'(?<=[।:]) (?=(?:আবশ্যিক বিষয়|ঐচ্ছিক বিষয়|অতিরিক্ত বিষয়|নৈর্বাচনিক বিষয়|ধারাবাহিক মূল্যায়ন|বিজ্ঞান বিভাগের|মুজাব্বিদ))'.replace('য়',fixt('য়')),'\n',x[4])
b[k:]=R(r,2)
# --- medical and dental council
s=go('bangladesh-medical-and-dental'); E='bangladesh-medical-and-dental'
def M(p,y0,y1,*xs): return [x for x in med.med(E,p,y0,y1,xs)]
fx=fixt; ALL=fx('(সকল বিশ্ববিদ্যালয়)'); DF=fx('ডক্টর অব ফিলসফি'); LM=fx('লাইসেনশিয়েট ইন মেডিসিন')
def tidy(rows):
    o=[]
    for x in rows:
        c=[fx(t) for t in x['c']]
        for q in (DF,LM):
            if q in c[0]: c[0]=c[0].replace(q,'').strip(); c[1]=(q+' '+c[1]).strip()
        if c[0]==ALL and not c[1] and o and o[-1][1]: o[-1][0]+='\n'+ALL; continue
        o.append(c)
    return o
def at(r,t,i=0): return [k for k,x in enumerate(r) if x[i].startswith(fx(t))][0]
a=tidy(M(1,255,700,120,233,332,414)+M(2,177,700,120,232,332,414)+M(3,181,700,120,226,332,414))
b2_=tidy(M(4,259,700,120,232,332,439)+M(5,175,700,120,232,332,439)+M(6,168,700,120,232,332,439)+M(7,175,700,120,225,324,423))
k=at(b2_,'(খ) পাঞ্জাব'); b2_[k][1]=b2_[k][1].replace(fx('সার্জারী ব্যাচেলর'),fx('সার্জারী\nব্যাচেলর'),1); b2_[k][2]=b2_[k][2].replace(') ',')\n'); k=at(b2_,'(গ) পেশোয়ার'); b2_[k][1]=b2_[k][1].replace(fx('সার্জারী ব্যাচেলর'),fx('সার্জারী\nব্যাচেলর'),1)
k=at(b2_,'ইউনিভার্সিটি মালায়া'); b2_[k][0]=b2_[k][0].replace(fx(' ইউনিভার্সিটি পেরু'),fx('\nইউনিভার্সিটি পেরু')).replace(fx(' আনতারা'),fx('\nআনতারা'))
k=at(b2_,'কোবে'); 
c1=tidy(M(8,300,700,120,225,324,423)+M(9,176,262,120,225,322,423))
k=at(c1,'(খ)'); c1[k][0]+=' '+c1[k+1][0]; c1[k+1][0]=''
c2=tidy(M(9,362,700,120,250,322,475)+M(10,168,700,120,250,333,423)+M(11,173,700,120,244,360,450)+M(12,172,700,120,244,360,450)+M(13,120,150,120,244,360,450)+M(13,196,700,120,244,360,450)+M(14,192,700,120,244,360,450)+M(15,202,700,120,244,360,450))
k=at(c2,'ওকায়ামা'); assert c2[k+1][0]==fx('মেডিকেল স্কুল'); c2[k][0]+=' '+c2.pop(k+1)[0]
k=at(c2,'হিরোসাকি'); assert c2[k+1][0].startswith(fx('স্কুল অব মেডিসিন হিরো')); c2[k][0]=fx('হিরোসাকি ইউনিভার্সিটি স্কুল অব মেডিসিন'); c2[k+1][0]=fx('হিরোশিমা ')+c2.pop(k+2)[0]
k=[i for i,x in enumerate(c2) if fx('টিউবারকলোসিস') in x[1]][0]; assert c2[k+1][1]==fx('ডিপ্লোমা'),c2[k:k+2]; u,v=c2[k][1].split(fx(' টিউবার')); w=c2[k][2].split(' ',1); c2[k][1]=u; c2[k][2]=w[0]; c2[k+1][1]=fx('টিউবার')+v+fx(' ডিপ্লোমা'); c2[k+1][2]=w[1]
k=[i for i,x in enumerate(c2) if fx('মাস্টাব') in x[1]][0]; u,v=c2[k][1].split(fx(' মাস্টাব')); w=c2[k][2].split(') '); c2[k][1]=u; c2[k][2]=w[0]+')'; c2.insert(k+1,['',fx('মাস্টাব')+v,w[1],''])
k=at(c2,'মালয়েশিয়া'); c2[k][0]+=' '+c2[k+1][0]; c2[k][1:]=c2.pop(k+1)[1:]
k=[i for i,x in enumerate(c2) if fx('ব্যাক্টারিওলজী') in x[1]][0]; c2[k][2]+=fx('\nডিপিব্যাক্ট\nডিপিব্যাক্ট')
d1_=tidy(M(16,283,700,120,232,342,423)+M(17,178,700,120,232,342,423)+M(18,178,700,120,232,342,423))
k=[i for i,x in enumerate(d1_) if fx('কলকাতা') in x[1]][0]; d1_[k][1]+=' '+d1_[k+1][1]+' '+d1_[k+2][1]; d1_[k+1:k+3]=[]
HM=lambda a:[[a,'স্বীকৃত মেডিকেল চিকিৎসা-শিক্ষা যোগ্যতা','নিবন্ধনের জন্য সংক্ষেপণ','মন্তব্য'],['১','২','৩','৪']]
HD=[['বিশ্ববিদ্যালয় এবং ডেন্টাল প্রতিষ্ঠানের নাম','স্বীকৃত ডেন্টাল চিকিৎসা-শিক্ষা যোগ্যতা','নিবন্ধনের জন্য সংক্ষেপণ','মন্তব্য'],['(১)','(২)','(৩)','(৪)']]
B_='বিশ্ববিদ্যালয় এবং মেডিকেল প্রতিষ্ঠানের নাম'
setlaw(LAWS,s,[('বাংলাদেশে অবস্থিত মেডিকেল প্রতিষ্ঠান কর্তৃক প্রদত্ত স্বীকৃত যোগ্যতা, স্নাতক পর্যায় (প্রথম তফসিল)',[H('প্রথম তফসিল'),H('(ধারা ১২ (২) দ্রষ্টব্য)'),H('বাংলাদেশে অবস্থিত মেডিকেল প্রতিষ্ঠান কর্তৃক প্রদত্ত স্বীকৃত মেডিকেল চিকিৎসা-শিক্ষা যোগ্যতা (স্নাতক পর্যায়ে)')]+R(HM('বিশ্ববিদ্যালয় ও মেডিকেল প্রতিষ্ঠানের নাম')+a,2),[]),
 ('বাংলাদেশের বাহিরে অবস্থিত মেডিকেল প্রতিষ্ঠান কর্তৃক প্রদত্ত স্বীকৃত যোগ্যতা, স্নাতক পর্যায় (দ্বিতীয় তফসিল)',[H('দ্বিতীয় তফসিল'),H('(ধারা ১২ (২) দ্রষ্টব্য)'),H('বাংলাদেশের বাহিরে অবস্থিত মেডিকেল প্রতিষ্ঠান কর্তৃক প্রদত্ত স্বীকৃত মেডিকেল চিকিৎসা-শিক্ষা যোগ্যতা (স্নাতক পর্যায়ে)')]+R(HM('দেশ, বিশ্ববিদ্যালয় এবং মেডিকেল প্রতিষ্ঠানের নাম')+b2_,2),[]),
 ('স্বীকৃত চিকিৎসা-শিক্ষা যোগ্যতা, স্নাতকোত্তর ডিগ্রী বা ডিপ্লোমা (তৃতীয় তফসিল)',[H('তৃতীয় তফসিল'),H('(ধারা ১৩ (২) দ্রষ্টব্য)'),H('বাংলাদেশে অবস্থিত ও বাংলাদেশের বাহিরে অবস্থিত মেডিকেল প্রতিষ্ঠান কর্তৃক প্রদত্ত স্বীকৃত চিকিৎসা-শিক্ষা যোগ্যতা (স্নাতকোত্তর ডিগ্রী বা ডিপ্লোমা)'),H('“ক” অংশ'),H('বাংলাদেশে অবস্থিত মেডিকেল প্রতিষ্ঠানসমূহ কর্তৃক প্রদত্ত স্বীকৃত মেডিকেল চিকিৎসা-শিক্ষা যোগ্যতার স্নাতকোত্তর ডিগ্রী বা ডিপ্লোমা')]+R(HM(B_)+c1,2)+[H('“খ” অংশ'),H('বাংলাদেশের বাহিরে অবস্থিত মেডিকেল প্রতিষ্ঠান কর্তৃক প্রদত্ত স্বীকৃত মেডিকেল চিকিৎসা শিক্ষা-যোগ্যতার স্নাতকোত্তর ডিগ্রী বা ডিপ্লোমা')]+R(HM(B_)+c2,2),[]),
 ('স্বীকৃত ডেন্টাল চিকিৎসা-শিক্ষা যোগ্যতা (চতুর্থ তফসিল)',[H('চতুর্থ তফসিল'),H('(ধারা ১৪ দ্রষ্টব্য)'),H('বাংলাদেশে অবস্থিত ও বাংলাদেশের বাহিরে অবস্থিত ডেন্টাল প্রতিষ্ঠান কর্তৃক প্রদত্ত স্বীকৃত ডেন্টাল চিকিৎসা-শিক্ষা যোগ্যতা (ডিগ্রী বা ডিপ্লোমা)')]+R(HD+d1_,2),[]),
 ('নিবন্ধনযোগ্য মেডিকেল চিকিৎসা ডিপ্লোমাসমূহ (পঞ্চম তফসিল)',[H('পঞ্চম তফসিল'),H('(ধারা ১৫ দ্রষ্টব্য)'),H('নিবন্ধনযোগ্য মেডিকেল চিকিৎসা ডিপ্লোমাসমূহ')]+R([['মেডিকেল চিকিৎসা-শিক্ষা প্রতিষ্ঠান','নিবন্ধনযোগ্য চিকিৎসা মেডিকেল ডিপ্লোমা','নিবন্ধনের জন্য সংক্ষেপণ','মন্তব্য'],['(১)','(২)','(৩)','(৪)']]+tidy(M(19,252,340,120,225,324,396)),2),[])])
# --- nursing council
s=go('bangladesh-nursing'); E='bangladesh-nursing'; d_,_f=gr_doc(E); secs=[]; kn=fx('ক্রমিক')
for p in range(1,len(d_)+1):
    W_=words(sp(E,p)); i=[n for n,(y,r) in enumerate(W_) if fx(r[0][2]).startswith(kn)][0]; y0=W_[i][0]+(18 if p==4 else 4); hx=W_[i][1]
    nx=[r for y,r in W_[i+(2 if p==4 else 1):]]; x1=min(r[1][0] for r in nx if len(r)>1 and re.match(r'[\d০-৯]+\.?$',fx(r[0][2])))-5
    xs=[0,x1]+([min([q[0] for r in nx for q in r if q[0]>hx[2][0]-55 and q[0]>x1+150] or [404])-4] if len(hx)>2 else [])
    if p in(9,10): xs[2]=400 if p==9 else 370
    t=ctab(E,[(p,y0,790)],xs,start=0,pat=r'^[\d০-৯]+\.?$',up=3)
    if i: secs.append([[fx(' '.join(c for _,_,c in r)) for y,r in W_[:i]],[fx(c) for _,_,c in hx],t])
    else: secs[-1][2]+=t
out=[]
for h,hx,t in secs:
    m=re.match(fx('তফসিল')+r' (‘.’)(.*)',h[0]); T_=re.sub('বিএসসিইন','বিএসসি ইন',' '.join(h[1:])); num=[int(y['cells'][0].strip('.').translate(str.maketrans('০১২৩৪৫৬৭৮৯','0123456789'))) for y in t]; print('NUR',h[0],len(t),num==list(range(1,len(t)+1)),hx)
    out.append((T_+' ('+h[0]+')',[H(h[0]),H(T_)]+R([hx if hx[0]!=kn or True else hx])+t,[]))
setlaw(LAWS,s,out)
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
# ---- tail
def clean(t): return re.sub('\x02\\d*\x03','',glue(fixt(t))).replace('প্রস্ত্তত','প্রস্তুত').replace('বস্ত্র্র','বস্ত্র').strip()
bad=[]
for s_ in g:
    LAWS[s_]=(LAWS[s_][0],[list(x) for x in LAWS[s_][1]])
    for x in LAWS[s_][1]:
        used={n for y in x[2] for n in y.get('notes',[]) or []}
        if len(used)!=len(x[3] or []): bad.append((s_,x[0],sorted(used),x[3]))
        for y in x[2]:
            y['text']=clean(y['text'])
            if y.get('cells'): y['cells']=['\n'.join(clean(q) for q in c.split('\n')) for c in y['cells']]; y['text']=' | '.join(c.replace('\n',' ') for c in y['cells'] if c)
print('NOTES',*bad,sep='\n')
pickle.dump((g,LAWS),open(T+'batch6re.pkl','wb')); print(len(g))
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
pickle.dump((g,LAWS),open(T+'batch6re.pkl','wb')); print('fixed')
