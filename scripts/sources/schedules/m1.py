from mk import *
# --- ACC
I,N=load('914-0'); N={k:v for k,v in N.items()}
law('anti-corruption-commission-act-2004','তপশিল',[('s1','কমিশন যেসব অপরাধের অনুসন্ধান ও তদন্ত করিতে পারে (তফসিল)',[H('\x021001\x03[তফসিল')]+I[1:],
 'Lawsboi-এর টীকা (আইনের অংশ নয়): উপরের লেখা bdlaws-এর সরকারি কপি অনুযায়ী। দুর্নীতি দমন কমিশন (সংশোধন) অধ্যাদেশ, ২০২৫ (২৩ ডিসেম্বর ২০২৫)-এর ধারা ২৫ এই তফসিলের দফা (ঘ) প্রতিস্থাপন করিয়াছে; সরকারি কপিতে সেই পরিবর্তন এখনও তোলা হয় নাই। দফা (ঘ) ব্যবহারের আগে অধ্যাদেশটি দেখিয়া নিন।')],N)
# --- Village courts
I,N=load('938-0')
rows=[]
for x in I[11:]:
    c=[q for q in x['cells'][1:]]
    rows.append(dict(x,t='h' if c[0] in('ক্রমিক নং','(১)') else 'r',cells=c))
A='যখন দাবীকৃত অর্থের পরিমাণ অথবা অস্থাবর সম্পত্তির মূল্য অথবা অপরাধ সংশ্লিষ্ট স্থাবর সম্পত্তির মূল্য অথবা বকেয়া ভরণপোষণের পরিমাণ অনধিক ৩ (তিন) লক্ষ টাকা হয়।'
assert norm(A)==norm(''.join(r['cells'][2] for r in rows[2:]))
for r in rows[2:]: r['cells'][2]=A if r['cells'][0]=='১।' else 'ঐ'
last=rows[-1]; a,b=last['cells'][1].split('\n'); last['cells'][1]=a
law('village-courts-act-2006','তপশিল',[('s1','গ্রাম আদালতে বিচারযোগ্য মামলা (তফসিল)',[H('তফসিল'),H('প্রথম অংশ: ফৌজদারী মামলাসমূহ')]+I[1:8]+[dict(I[8],text=I[8]['text'])]+[I[9],H(I[10]['text'])]+rows+[P(b)],
 'Lawsboi-এর টীকা (আইনের অংশ নয়): মূল কপিতে দ্বিতীয় অংশের “পরিমাণ” ঘরটি সাতটি ক্রমিকের জন্য একটিই; এখানে প্রথম সারির পর “ঐ” লেখা হইয়াছে।')],N)
# --- Special powers
I,N=load('462-0')
k=next(k for k,x in enumerate(I) if x['text'].startswith('THE SCHEDULE'))
it=[H('THE SCHEDULE'),H('(See section 26)')]+[dict(x,cen=False,b=False,text=x['text'].replace('1.Off','1. Off')) for x in I[k+1:]]
law('special-powers-act-1974','Schedule',[('s1','Offences triable by Special Tribunals (The Schedule)',it,None)],N)
# --- Mobile court
I,N=load('1025-0')
law('mobile-court-act-2009','তপশিল',[('s1','মোবাইল কোর্টে বিচারযোগ্য আইন ও ধারা (তফসিল)',[H('তফসিল'),H('(ধারা ৬ দ্রষ্টব্য)')]+[dict(x,cen=False,b=False) for x in I[2:]],None)],N)
# --- Stamp
I,N=load('77-0'); r=lambda i:I[i]
X={}
X[62]=cut(I[62],(None,I[62]['cells'][2]),('(b) When such mortgage',''))
X[79]=cut(I[79],(None,'Two thousand Taka.'),('(b) If not as',''))
X[80]=cut(I[80],(None,'Five thousand Taka.'),('(ii) Where','Seven thousand Taka.'))
c=I[83]['cells'][1]; k=c.index('(c) When a collateral'); d=I[84]['cells'][1]; e=d.index('\nEXEMPTIONS')
X[83]=[dict(I[83],cells=['',c[:k].strip(),I[83]['cells'][2]]),dict(I[83],cells=['',c[k:].strip()+' '+d[:e],I[84]['cells'][2]]),dict(I[84],cells=['',d[e+1:],''])]; X[84]=[]
X[88]=cut(I[88],(None,''),('(a) When the loan',''))
X[90]=cut(I[90],(None,I[90]['cells'][2]),('(b) When the loan',''))
s=I[96]['cells'][2].split('\n'); X[96]=cut(I[96],(None,s[0]),('(c) of any',s[1]))
X[103]=cut(I[103],(None,''),('A. SEA',I[103]['cells'][2].replace('Takaor','Taka or')),('B. FIRE','')) if 0 else cut(I[103],(None,''),('A. SEA',I[103]['cells'][2]),('B. FIRE',''))
X[104]=cut(I[104],(None,'Two hundred Taka.'),('(ii) In any','Five hundred Taka.'),('C. ACCIDENT',''))
s=I[142]['cells'][2].split('\n'); X[142]=cut(I[142],(None,s[0]),('(ii) Above',s[1]),('B. Revocation',s[2]))
s=I[146]['cells'][2].split('\n'); X[146]=cut(I[146],(None,s[0]),('(b) In any',s[1]),('EXEMPTION',''))
s=I[148]['cells'][2].split('\n'); X[148]=cut(I[148],(None,s[0]),('(b) Of deb',s[1]),('(c) Of any',''))
X[140]=cut(I[140],(None,''),('A. Instrument',I[140]['cells'][2]))
X[155]=cut(I[155],(None,''),('A. Decl',I[155]['cells'][2]))
X[87]=[I[87]]
it=[H('\x021001\x03[SCHEDULE I'),H('(See Section 3)'),H('Stamp duty on instruments'),I[2]]
for i in range(4,158): it+=X.get(i,[I[i]])
for x in it:
    if x['t']=='r': x['cells']=[re.sub(r'\(No\.\n(\d)',r'(No. \1',re.sub(r'(exceeds|exceed)(Ten)\b',r'\1 \2',re.sub(r'\b(Taka)(or|but)\b',r'\1 \2',c)).replace('lacTaka','lac Taka').replace('value2000','value 2000').replace('section2','section 2')) for c in x['cells']]
it[-1]['cells'][-1]+=']'
law('stamp-act-1899','Schedule',[('s1','Stamp duty on instruments (First Schedule)',it,None)],N)
# --- Court fees
I,N=load('21-0'); N.pop('?')
N['1001']='SCHEDULE I was substituted '+N['1001']; N['13004']='SCHEDULE II was substituted '+N['13004']
for k in N: N[k]=N[k].replace('Court-st fees','Court-fees').replace('4 vide st Not','4 vide Not')
a=I[35]['cells'];b=I[36]['cells']; I[35]=dict(I[35],cells=[a[0]+' '+b[0],'',a[2]+' '+b[2]]); I[36]=None
I[41]=dict(I[41],cells=['','(b) If such amount or value exceeds fifty Taka.','2.00']); I[42]=None
for k in(55,56): I[k]['cells'][1]=I[k]['cells'][1].replace('\n[[[[[','').replace('[[[[[ ','')
c=I[67]['cells'][1]; k=c.index('Notes:'); I[67]=dict(I[67],cells=['',c[:k].strip(),I[67]['cells'][2]]); note67=dict(I[67],cells=['',c[k:],''])
I[87]=dict(I[87],cells=['','(a) When the value of the suit to which the order relates does not exceed Taka 1000.','100.00']); I[88]=dict(I[88],cells=['','(b) When the value of the suit exceeds Taka 1000.','200.00'])
a=I[94]['cells']; I[94]=dict(I[94],cells=[a[0]+' '+I[95]['cells'][0],'','25.00']); I[95]=None
x100=[dict(I[100],cells=['','(c) (i) to the High Court Division,','30.00']),dict(I[100],cells=['','(ii) to the Chief Revenue or Executive Authority.','200.00'])]
x102=[dict(I[102],cells=['','(ii) to any Civil Court other than the High Court Division,','20.00']),dict(I[102],cells=['','(b) to the Chief Revenue or Executive Authority,','50.00']),dict(I[102],cells=['','(c) to the High Court Division.','100.00'])]
I[103]=None
c=I[114]['cells']; I[114]=dict(I[114],cells=[c[0],'',c[-1]])
s1=[H('\x021001\x03[SCHEDULE I'),H('A. Ad valorem fees'),I[1]]+[x for x in I[3:67+1] if x]+[note67]+I[68:71]+[H('B. TABLE OF RATES OF AD VALOREM FEES LEVIABLE ON THE INSTITUTION OF SUITS'),I[73],I[75],I[76]]
s2=[H(I[77]['text']),H('FIXED FEES'),I[79]]
for k in range(81,119):
    s2+= x100 if k==100 else x102 if k==102 else [I[k]] if I[k] else []
def join_and(L):
    o=[]
    for x in L:
        if x['t']=='r' and [c for c in x['cells'] if c.strip()]==['and'] and o and o[-1]['t']=='r': o[-1]=dict(o[-1],cells=[*o[-1]['cells'][:1],o[-1]['cells'][1]+' and',*o[-1]['cells'][2:]]); continue
        o.append(x)
    for a,b in zip(o,o[1:]):
        if b['t']=='r' and len(b['cells'])>1 and b['cells'][1].startswith('and When'): a['cells'][1]+=' and'; b['cells'][1]=b['cells'][1][4:]
    return o
law('court-fees-act-1870','Schedules',[('s1','Ad valorem fees (First Schedule)',join_and(s1),None),('s2','Fixed fees (Second Schedule)',s2,'Note by Lawsboi (not part of the Act): the fourth column is printed in the official copy as the fee reduced by Notification No. 307-Law/2010; it gives a reduced fee only where one is shown.')],N)
if __name__=='__main__':
    import sys
    for s in LAWS: dump(s,int(sys.argv[1]) if len(sys.argv)>1 else 160)
