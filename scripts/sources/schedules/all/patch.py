import re
BN='কখগঘঙচছজঝঞটঠডঢণতথদধন'
def P(t,m=None,k='para'): 
    d={'kind':k,'text':t}
    if m: d['mark']=m
    return d
def join(bl,i): bl[i]['text']+=' '+((bl[i+1].get('mark')or'')+' '+bl[i+1]['text']).strip(); del bl[i+1]
def split_clauses(bl):
    out=[]
    for b in bl:
        while b['kind']=='clause' and re.fullmatch(r'\([ক-ন]\)',b.get('mark')or''):
            i=BN.find(b['mark'][1]); m=re.search(r'(?<=[;।,]) \(%s\) '%BN[i+1],b['text']) if 0<=i<len(BN)-1 else None
            if not m: break
            out.append({**b,'text':b['text'][:m.start()]}); b={**b,'mark':'(%s)'%BN[i+1],'text':b['text'][m.end():]}
        out.append(b)
    return out
def patch(L):
    def S(s,n): return [x for x in L[s][1] if x[0]==f's{n}'][0][2] if s in L else None
    b=S('local-government-pourashava-act-2009',5)
    if b and b[6]['text']==b[0]['text']: del b[3:9]
    b=S('agricultural-marketing-act-2018',1)
    if b:
        i=0
        while i<len(b)-1:
            if re.fullmatch('[০-৯]+[.]',b[i+1].get('mark')or''): join(b,i)
            else: i+=1
    b=S('conciliation-of-disputes-municipal-areas-board-act-2004',1)
    if b is None:
        for s in L:
            if s.startswith('conciliation'): b=S(s,1)
    if b:
        for i,x in enumerate(b):
            if x['text'].strip()=='২৭।': join(b,i-1); break
    for s in L:
        if s.startswith('pirojpur'):
            for x in L[s][1]: x[2][:]=split_clauses(x[2])
    b=S('gift-tax-act-1990',1)
    if b and len(b)==8:
        R=[('(১)','দানের উপর কর অব্যাহতি সীমার অতিরিক্ত মূল্যের পাঁচ লক্ষ টাকার উপর','৫%'),('(২)','প্যারা (১) এ উল্লিখিত অতিরিক্ত মূল্যের পরবর্তী অতিরিক্ত দশ লক্ষ টাকার উপর','১০%'),('(৩)','প্যারা (২) এ উল্লিখিত অতিরিক্ত মূল্যের পরবর্তী বিশ লক্ষ টাকার উপর','১৫%'),('(৪)','প্যারা (৩) এ উল্লিখিত অতিরিক্ত মূল্যের অবশিষ্টাংশের উপর','২০%')]
        b[3:]=[{'kind':'row','text':' | '.join(c),'cells':list(c),**({'head':True} if i==0 else {})} for i,c in enumerate([('ক্রমিক','দান','হার')]+R)]
    b=S('rajshahi-university-act-1973',2)
    if b and b[7]['text'].startswith('Name and Relation-'):
        R=[['Name and address of the nominee or nominees.','Relationship with the subscriber.','Whether major or minor; if minor state his age.','Amount or share of deposit.','Name and address of the person to whom payment is to be made on behalf of the minor.','Sex and percentage of person mentioned in column 5.'],['1','2','3','4','5','6']]
        b[7:9]=[{'kind':'row','text':' | '.join(c),'cells':c,**({'head':True} if i==0 else {})} for i,c in enumerate(R)]
    H=lambda t:{'kind':'head','text':t}
    def R(rows,head=1): return [{'kind':'row','text':' | '.join(q for q in c if q),'cells':list(c),**({'head':True} if i<head else {})} for i,c in enumerate(rows)]
    b=S('rajshahi-university-act-1973',2)
    if b:
        i=[k for k,y in enumerate(b) if y['text']=='Group A Group B']
        if i:
            i=i[0]; b[i:i+6]=R([['Group A','Group B'],['(i) Economics,','(i) Statistics,'],['(ii) Political Science,','(ii) Islamic History,'],['(iii) History,','(iii) Geography,'],['(iv) Sociology,','(iv) Law,'],['(v) Bengali,','(v) Public Administration:']])
    for s in L:
        if s.startswith('pirojpur'):
            b=S(s,1); i=[k for k,y in enumerate(b) if y['text'].startswith('— (ক) উপাচার্য')]
            if i:
                i=i[0]; print('   end',[(y['kind'],y['text'][-60:]) for y in b[-3:]]); k=[k for k,y in enumerate(b) if y['text']=='।'][0]; b[k-1]['text']+='।'; del b[k]; a,c,d=re.split(r' \([৬৭]\) ',b[i-1]['text']); c1,c2=c.split(': তবে শর্ত',1)
                b[i-1:i+1]=[P(a),P(c1+':','(৬)'),P('তবে শর্ত'+c2),P(d+'—','(৭)'),P('উপাচার্য, যিনি ইহার সভাপতিও হইবেন;','(ক)','clause')]
        if s.startswith('international-fin'):
            b=S(s,2)
            if b[5]['text'].startswith('Status of the'):
                b[44]['text']=b[44]['text'].replace('Bank with regard to Action may','Action may').replace('court of judicial process competent','court of competent')
                b[35]['notes']=[3]; [x for x in L[s][1] if x[0]=='s2'][0][3].append(b[45]['text']); 
                b[17]['text']+=' '+b[18]['text']; b[17]['text']=b[17]['text'].replace('assets from restrictions To','To')
                for i,t,cut in ((5,'Status of the Fund','Fund '),(10,'Immunity from judicial process','judicial process '),(12,'Immunity from other action','other action '),(14,'Immunity of archives','archives '),(16,'Freedom of assets from restrictions',''),(38,'Status of the Bank','Bank '),(43,'Position of the Bank with regard to judicial process','')):
                    assert b[i+1]['text'].startswith(cut),(i,b[i+1]); b[i+1]['text']=b[i+1]['text'][len(cut):]; n=re.search(r'Section \d\.$',b[i]['text'])[0]; b[i]=(H(t),n)
                del b[45]; del b[18]
                o=[]
                for y in b:
                    if isinstance(y,tuple): o+=[y[0],P(y[1])]
                    else: o.append(y)
                # the number stands on its own line in print: give it to the text that follows
                q=[]
                for y in o:
                    if q and re.fullmatch(r'\[?Section \d\.',q[-1]['text']) and y['kind']=='para': y={**y,'text':q[-1]['text']+' '+y['text'],**({'notes':sorted(set(q[-1].get('notes',[])+y.get('notes',[])))} if q[-1].get('notes') or y.get('notes') else {})}; q.pop()
                    q.append(y)
                b[:]=q
