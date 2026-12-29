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
