exec(open('b6run.py').read().split('# --- rehabilitation council')[0])
from blanks import blanks,BL
import amd,rev,lr
def notate(b,N):
    """\\x02id\\x03 marks -> note numbers of this section"""
    ids=[]
    for y in b:
        L=[]
        for k in ('mark','text'):
            if y.get(k): L+=amd.NT.findall(y[k]); y[k]=amd.NT.sub('',y[k]).strip()
        if y.get('cells'):
            for c in y['cells']: L+=amd.NT.findall(c)
            y['cells']=[amd.NT.sub('',c).strip() for c in y['cells']]
        for i in L:
            assert i in N,i
            if i not in ids: ids.append(i)
        if L: y['notes']=sorted({ids.index(i)+1 for i in L})
    return b,[N[i] for i in ids]
# --- 1913 public demands
s=go('public-demands'); q=[list(x) for x in LAWS[s][1]]; b=q[2][2]; blanks(b,s,range(40,57))
q[0][2][2]['text']+=' '+q[0][2].pop(3)['text']
for y in q[1][2]:
    if y['text'] in('Investigation of Claims and Objections.','Sale generally.','Sale of movable property.','Sale of immovable property.'): y['kind']='head'
def fee(a):
    i=[k for k,y in enumerate(q[1][2]) if y['text']=='Tk. p.'][0]; b_=q[1][2]; t=b_[i+1]['text']
    nxt=b_[i+2]['text'].replace('… … …','').strip(); amt=b_[i+3]['text']; b_[i]['text']='\0'; b_[i+2]['text']='\0'; b_[i+3]['text']='\0'; b_[i+1]['text']=(t+' '+nxt).strip()+f' … Tk. p. {amt}'
for a in range(3): fee(a)
i=[k for k,y in enumerate(q[1][2]) if y['text'].startswith('Rules 62 to 64 not to apply')][0]; y=q[1][2][i]; y['text'],t66=y['text'].split(' Postponement'); j=[k for k,z in enumerate(q[1][2]) if z.get('mark')=='66.'][0]; q[1][2].insert(j,H('Postponement'+t66))
sweep(q[1][2]); o=[]
def at(t): return [k for k,y in enumerate(b) if y['text'].startswith(t)]
def put(t,new,n=1):
    k=at(t); assert len(k)==1,(t,len(k)); nt=[z for y in b[k[0]:k[0]+n] for z in y.get('notes',[])]; b[k[0]:k[0]+n]=new
    if nt: new[0]['notes']=nt
put('To ________ WHEREAS ________ Certificate-debtor in',[P(f'To {BL}'),P(f'WHEREAS {BL} Certificate-debtor in certificate case No. {BL} of {BL} 19__ is a {BL} receiving his Salary / or allowance at your {BL} certificate-holder in the said hands; and whereas {BL} case, has applied in this Court for the attachment of the salary / or allowances of the said {BL} to the extent of {BL} due to him under the certificate, you are hereby required to withhold the said sum of {BL} from the salary / or allowances of the said {BL} in monthly instalments of {BL} and to remit the said sum / or monthly instalments to this Court.')],3)
put('NOTICE is hereby given',[P('NOTICE is hereby given that, under rule 44 in Schedule II to the [* * *] Public Demands Recovery Act, 1913, an order has been passed by me for the sale of the property mentioned in the annexed schedule, in satisfaction of the claim of the certificate-holder, under the certificate mentioned in the margin, amounting, with costs and interest up to date of sale to the sum of Taka.'),P(f'[In the margin:] Certificate No. {BL} of 19__, under which {BL} is the certificate-holder and {BL} is the certificate-debtor.')],2)
put('In the absence of any order',[P(f'In the absence of any order of postponement, the sale will be held by {BL} at the monthly sale commencing at {BL} o’clock on the {BL} at {BL}'),P('In the event, however, of the debt above specified, and of the cost of the sale being tendered or paid before the knocking down of any lot, the sale will be stopped.')])
k=at('AND TO')[0]; assert b[k-1]['text'].startswith('To'); b[k-1]=P(f'To {BL}'); b[k]=P(f'AND TO {BL}')
put('WHEREAS ________ has become the purchaser at a public sale-in',[P(f'WHEREAS {BL} has become the purchaser at a public sale-in execution of Certificate No. {BL} of 19__, being debts due from you {BL} to you {BL} it is ordered that you {BL} receiving and you {BL} be, and you are hereby prohibited from making payment of the said debt to any person or persons except the said {BL}')],2)
k=at('and you ________ , the Secretary')[0]; b[k]['text']+=' '+b.pop(k+1)['text']; b[k-1]['text']+=' '+b.pop(k)['text']
k=at('remove or dispose of')[0]; b[k-1]['text']+=' '+b.pop(k)['text']
k=at('Prohibitory order, where the property consists of debts')[0]; b[k]=H(b[k]['text'].replace(BL+' ',''))
for y in b:
    t=y['text']
    if y['kind']=='para' and (re.fullmatch(r'[\[(]+See (?:rule|Rule|section)s?.*',t) or t in('Attachment in Execution.','Attachment.') or t.startswith('Prohibitory order')): y['kind']='head'
o=[]
for y in b:
    if y['kind'] in('head','row'): o.append(y); continue
    t=y['text'].replace('has ________ failed ________ to ________ satisfy','has failed to satisfy').replace('certificate 2[No.','certificate [No.').replace('section of the * * *]','section of the * * *]').replace('divident s','dividents')
    t=re.sub(r'\b19 (?:________ )?(?=[,.;)])',r'19__ ',t); t=re.sub(r'\b19 ________ (?!,)',r'19__ ',t); t=t.replace('19__ .','19__.').replace('19__ ,','19__,').replace('________ ,','________,').replace('________ .','________.')
    for u_,v_ in (('sold to ________ the ________ purchaser','sold to ________ the purchaser'),('said ________ the ________ certified','said ________ the certified'),('PRISON ________ AT','PRISON AT'),('at ________ Whereas','at ________\x01Whereas'),('……… ________ Under orders','………\x01Under orders'),('OFFICER OF ________ The humble','OFFICER OF ________\x01The humble'),(', ________ 19__,',', 19__,'),('in ________ execution','in execution')): t=t.replace(u_,v_)
    m=re.match(r'To ________ (?=(?:The|THE|WHEREAS|Whereas|You|SIR|AND)\b)(.*)$',t,re.S); y['text']=t
    if m: o.append(P(f'To {BL}')); y['text']=m[1]
    m=re.match(r'(A\. ?B\.,?) ________,? (.*)$',y['text'])
    if m: o.append(P(m[1])); y['text']=m[2]
    m=re.match(r'(.*?) (Verified by me on|I further certify that|Under orders passed this day|\[If the certificate is signed|Dated this)( .*)$',y['text'],re.S)
    if m and not y['text'].startswith(m[2]):
        n_=y.pop('notes',None); o.append({**y,'text':m[1]}); y={'kind':'para','text':m[2]+m[3]}
        if n_: o[-1]['notes']=n_
        m=re.match(r'(\[If the certificate.*?\]) (I further.*)$',y['text'],re.S)
        if m: o.append(P(m[1])); y=P(m[2])
    if y['text'].startswith('Certificate-Officer. ________ Schedule'): o.append(P('Certificate-Officer.')); y=H('Schedule of property.')
    if y['text'].endswith(('Certificate-officer of','AGAINST','except the said','PRISON AT','on the ground that','certificate-debtor')) and len(y['text'])>12 and not y['text'].startswith('*'): y['text']+=' '+BL
    o.append(y)
o2=[]
for y in o:
    pp=y['text'].split('\x01'); o2.append({**y,'text':pp[0]}); o2+=[P(z) for z in pp[1:]]
o=o2
q[2][2]=o; q[1][1]='Rules (Schedule II)'; LAWS[s]=(LAWS[s][0],q)
# --- 1973 Dhaka university
s=go('dhaka-university-order'); q=[list(x) for x in LAWS[s][1]]; b=q[1][2]; N=q[1][3]
for y in q[0][2]:
    m=re.match(r'^(\[36\.) (.*)$',y['text'],re.S)
    if m: y['mark'],y['text']=m[1],m[2]
cu=[i for i,y in enumerate(b) if re.match('THE (SECOND|THIRD|FOURTH|FIFTH|SIXTH) STATUTES',y['text'])]; assert len(cu)==5,cu
TT=['Institute of Education and Research','Institute of Statistical Research and Training','Institute of Business Administration','Institute of Nutrition','Institute of Modern Languages']; W5=['Second','Third','Fourth','Fifth','Sixth']
for i in cu: print('DU',[y['text'] for y in b[i:i+3]])
S=[(q[0][1],q[0][2],q[0][3])]; ed=[0]+cu+[len(b)]
for k in range(6):
    p=b[ed[k]:ed[k+1]]; us=sorted({n for y in p for n in y.get('notes',[]) or []})
    for y in p:
        if y.get('notes'): y['notes']=[us.index(n)+1 for n in y['notes']]
    m=re.match(r'(THE \w+ STATUTES OF THE UNIVERSITY) (Statutes.*)$',p[0]['text'],re.S)
    if m: p[:1]=[H(m[1]),H(m[2])]
    if k and p[1]['kind']=='head' and p[2]['kind']=='head' and k!=4: p[1]['text']+=' '+p.pop(2)['text']
    if k==4: p[0]['text']+=' '+p.pop(1)['text']
    S.append(('Forms (Appendix A, B and C)' if k==0 else f'The {W5[k-1]} Statutes: {TT[k-1]}',p,[N[n-1] for n in us]))
setlaw(LAWS,s,S)
# --- 1978 law reforms
s=new('law-reforms-ord','Schedule'); N={}; o=lr.lr(N); fixq=[]
for L in o:
    a=[]
    for t,x,z in L[3]:
        pp=re.split(r' (?=(?:250-I|265-I)\. )',t); a+=[[u,x,z] for u in pp]
    L[3]=a
b=[H('THE SCHEDULE'),H('(See section 2)')]+amd.blocks(o)
def at(t,k=0): r=[i for i,y in enumerate(b) if ((y.get('mark') or '')+' '+y['text']).strip().startswith(t)]; assert r,t; return r[k]
def tabl(a,z,rows,h=0): i=at(a); j=[k for k in range(i,len(b)) if ((b[k].get('mark') or '')+' '+b[k]['text']).strip().startswith(z)][0]; b[i:j]=R(rows,h)
D='Ditto.'
tabl('“Wrongfully','(ii) after',[['“Wrongfully confining for ten or more days.','344','Ditto.”;']])
tabl('“Assault or crim','(iii) after',[['“Assault or criminal force to women with intent to outrage her modesty.','354','The women assaulted or to whom the criminal force was used.”;']])
tabl('“Theft, where','(iv) after',[['“Theft, where the value of the property stolen does not exceed Taka five hundred.','379','The owner of the property stolen.'],['Theft by clerk or servant of property in possession of master, where the value of the property stolen does not exceed Taka five hundred.','381','Ditto.”;']])
tabl('“Criminal breach of trust, where','(v) after',[['“Criminal breach of trust, where the value of the property does not exceed Taka five hundred.','406','The owner of the property in respect of which the breach of trust has been committed.'],['Criminal breach of trust by a carrier, wharfinger, etc., where the value of the property does not exceed Taka five hundred.','407',D],['Criminal breach of trust by a clerk or servant, where the value of the property does not exceed Taka five hundred.','408',D],['Dishonestly receiving stolen property, knowing it to be stolen, where the value of the property does not exceed Taka five hundred.','411','The owner of the property stolen.'],['Assisting in the concealment or disposal of stolen property, knowing it to be stolen, where the value of the stolen property does not exceed Taka five hundred.','414','Ditto.”;']])
tabl('“Fraudulent removal','(b) in sub-section (5)',[['“Fraudulent removal or concealment of property, etc., to prevent distribution among creditors.','421','The creditors who are affected thereby.'],['Fraudulently preventing from being made available for his creditors a debt or demand due to the offender.','422','The creditors who are affected thereby.'],['Fraudulent execution of deed of transfer containing false statement of consideration.','423','The person affected thereby.'],['Fraudulent removal or concealment of property.','424',D],['Mischief by killing or maiming animal of the value of Taka ten or upwards.','428','The owner of the animal.'],['Mischief by killing or maiming cattle, etc., of any value or any other animal of the value of Taka fifty or upwards.','429','The owner of the cattle or animal.”;']])
tabl('“OFFENCES AGAINST','99.',[[str(i) for i in range(1,9)],['If punishable with death, transportation or imprisonment for not less than three years.','May arrest without warrant.','Warrant.','Not bailable.','Not compoundable.','..','..','Court of Session.'],['If punishable with imprisonment for not less than two years and not more than three years.',D,D,'Ditto. Except in cases under the Arms Act, 1878, section 19, which shall be bailable.',D,'..','..','Magistrate of the first class or second class.'],['If punishable with imprisonment for not more than two years or with fine only.','Shall not arrest without warrant.','Summons','Bailable.',D,'..','..','Any Magistrate.”.']],1)
i=[k for k,y in enumerate(b) if y['kind']=='row' and y['cells'][0]=='1' and len(y['cells'])==8][0]; b.insert(i,H('“OFFENCES AGAINST OTHER LAWS.'))
i=at('“CHAPTER XXI OF'); b[i:i+1]=[H('“CHAPTER XXI'),H('OF TRIAL OF WARRANT CASES BY MAGISTRATES'),H('A.- Cases instituted on a police report.')]
i=at('“CHAPTER XXIII OF'); b[i:i+1]=[H('“CHAPTER XXIII'),H('OF TRIALS BEFORE COURTS OF SESSION')]
for y in b:
    if re.match(r'(B\. Cases instituted otherwise|C\. Conclusion of trial)',(y.get('mark') or '')+' '+y['text'].strip()): y['kind']='head'
setlaw(LAWS,s,[('Amendments of Laws (Schedule)',b,[])])
# --- 1973 revision and declaration
s=new('bangladesh-laws-revision','Schedules'); N={}; o=rev.rv(N)
for L in o:
    if not L[2]:
        m=re.match(r'^([IVXL]+) (The .*)$',L[1])
        if m: L[1],L[2]=m[1],m[2]
        else: assert 'corruption' in L[1],L; L[1],L[2]='E.P. Act XXVI','The Anti-corruption Act, 1957.'
    L[1]=re.sub(r'[,.]$','',L[1]).replace('Act, ','Act ')
def ptab(ps,xs,hd):
    rows=[]
    for p,a,z in ps:
        L=amd.cols(rev.page(p,a,z,xs),xs,N,0,0)
        for y,c in L:
            if p==339 and y<218: continue
            c=[' '.join(t for *_,t in k).strip() for k in c]
            if re.fullmatch(r'(?:\x02\d+\x03)?\[?\d+\.?',c[0]) and c[1]: rows.append(c)
            elif re.fullmatch(r'\x02\d+\x03',c[0]) and not any(c[1:]): rows.append(c+['~'])
            else: rows[-1]=[amd.eng.glue(u,v) if u and v else u or v for u,v in zip(rows[-1],c)]
    o=[];p=''
    for c in rows:
        if c[-1]=='~' : p=c[0]; continue
        o.append([p+c[0]]+c[1:]); p=''
    n=[int(re.sub(r'\x02\d+\x03|\D','',re.sub('\x02\\d+\x03','',c[0]))) for c in o]; print('rows',len(o),n==list(range(1,len(o)+1)),[(a,b_) for a,b_ in zip(n,n[1:]) if b_!=a+1])
    return R([hd]+o)
HD=['Sl. No.','Year of the Statute','Number of the Statute','Short title of the Statute']
f1=[H('THE FIRST SCHEDULE'),H('(LAWS REPEALED)'),H('(See Article 2)')]+ptab([(1,228,720)]+[(p,157,720) for p in range(2,18)]+[(18,157,470)],[100,152,215,296-0],HD)
f3=[H('THE THIRD SCHEDULE'),H('\x02339001\x03[(LAWS DECLARED TO BE NO PART OF THE LAWS OF BANGLADESH)]'),H('(See Article 4)')]+ptab([(339,150,720),(340,168,720),(341,166,720)],[100,152,203,250],HD)
print(f3[1],amd.NT.findall(repr(f3[1])))
S=[('Laws Repealed (First Schedule)',)+notate(f1,N)]; part=[]; cnt=0; groups=[]
for L in o:
    B=amd.blocks([L]); 
    if cnt+len(B)>520 and part and part[-1][0][0][-4:]!=L[0][-4:]: groups.append(part); part=[]; cnt=0
    part.append((L,B)); cnt+=len(B)
groups.append(part); yr=lambda t:re.sub(r'\x02\d+\x03|\D','',re.sub('\x02\\d+\x03','',t))
for k,p in enumerate(groups):
    b=([H('THE SECOND SCHEDULE'),H('(LAWS AMENDED)'),H('(See Article 3)')])+[y for _,B in p for y in B]; a,z=yr(p[0][0][0]),yr(p[-1][0][0]); print('grp',a,z,len(p),len(b))
    S.append((f'Laws Amended, {a} to {z} (Second Schedule)',)+notate(b,N))
S.append(('Laws Declared to be No Part of the Laws of Bangladesh (Third Schedule)',)+notate(f3,N))
for x in S:
    for y in x[1]:
        y['text']=y['text'].replace('‟','’')
        if y.get('cells'): y['cells']=[c.replace('‟','’') for c in y['cells']]
setlaw(LAWS,s,S)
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
pickle.dump((g,LAWS),open(T+'batch7.pkl','wb')); print(len(g))
