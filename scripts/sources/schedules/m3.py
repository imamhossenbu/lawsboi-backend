import copy
from mk import *
N=pickle.load(open('n75.pkl','rb')); its=pickle.load(open('75.pkl','rb')); F,_=pickle.load(open('75f.pkl','rb'))
N['119001']='"SCHEDULE III" was substituted by section 101 of the Code of Criminal Procedure (Amendment) Act, 2009 (Act No. XXXII of 2009) (with effect from 1st November, 2007).'
its=copy.deepcopy(its)
def ab(x):
    f=lambda t:Z.sub(lambda m:f"\x02{int(m[1]) if int(m[1])>999 else x['page']*1000+int(m[1])}\x03",t)
    if x['t']=='p': x['text']=f(x['text'])
    else: x['cells']=[f(c) for c in x['cells']]
    return x
its=[ab(x) for x in its]
M=lambda n:f'\x02{n}\x03'
its[490]['cells'][7]=M(117001)+'[Any Judicial Magistrate]'
its[493]=dict(H(M(118001)+'[OFFENCES AGAINST OTHER LAWS]'),page=118)
for i in(113,):
    for x in its:
        if x['page']==113 and x['t']=='p' and '***' in x['text']: x['text']=x['text'].strip()
s2=[x for k,x in enumerate(its[:497]) if k not in(340,341,4)]
for x in s2:
    if x['t']=='h': x['h']=True
    if x['t']!='p': x['cells']=[re.sub(r'\s+\*\s*$','',c) if len(c)>3 else c for c in x['cells']]
s3=its[497:591]; s3=s3[1:]; s3[0:1]=[H(M(119001)+'[SCHEDULE III'),H('(See section 36)'),H('ORDINARY POWERS OF MAGISTRATES')]
def rom(L):
    out=[]
    for x in L:
        t=x['text'].replace('‟','’')
        if out and re.match(r'(506\.|\(b\)\.)$',t): out[-1]['text']+=('' if t[0]=='5' else ' ')+t; continue
        m=re.match(r'(IV|V)(\. A Magistrate of the (?:second|third) class by .*?Magistrate-) (Power .*)$',t)
        if m: out+=[dict(x,text=m[1]+m[2],b=True),dict(x,text=m[3])]; continue
        x=dict(x,text=t)
        if re.match(r'[IVX]+\. ',t) or t.startswith('ADDITIONAL POWERS'): x['b']=True
        out.append(x)
    return out
s3=rom(s3); s4=its[592:617]; s4[0]=H(M(125001)+'[SCHEDULE IV'); s4=rom(s4)
s5=[x if not x.get('sig') else dict(x,text=re.sub(r'\s{3,}',' …… ',x['text'].strip())) for x in F]
E2='In column 7, the words "transportation for life" marked with an asterisk (*) are to be read as "imprisonment for life" under section 3 of the Penal Code (Amendment) Ordinance, 1985 (Ordinance No. XLI of 1985). "Ditto" means the same as the entry above it in that column.'
law('crpc-1898','Schedules',[('s2','Schedule II: Tabular Statement of Offences',s2,E2),('s3','Schedule III: Ordinary Powers of Magistrates',s3,None),('s4','Schedule IV: Additional Powers with which Magistrates may be Invested',s4,None),('s5','Schedule V: Forms',s5,'"……" marks a blank to be filled in, left empty in the printed form.')],N)
for sec in LAWS['crpc-1898'][1]:
    for b in sec[2]:
        if b.get('mark') in('(Seal)','(name)'): b['text']=b.pop('mark')+' '+b['text']; b['kind']='para'
if __name__=='__main__': dump('crpc-1898')
