"""wildlife schedules: ruled species lists -> stream of ('H',text) / ('R',[n,...]) / ('C',header cells) per page"""
import re
BN='০১২৩৪৫৬৭৮৯'; num=lambda s:int(s.translate(str.maketrans(BN,'0123456789')))
# names whose letters are drawn out of order, typed from the page picture: (page, scientific name) -> Bangla name
FIX={(33,'Carcharhinus leucas'):'বলি হাঙ্গর, ঘ-বলি হাঙ্গর, গোছা কামট',(33,'Hemipristis elongata'):'শিয়াল-বলি হাঙ্গর, শাঁখাদাঁতী বলি হাঙ্গর',
     (57,'Serilophus rubropygius'):'ধুসর-ভ্রু মোটাঠুঁটি',(79,'Acrocephalus orinus'):'লম্বাঠুঁটি নলফুটকি',(83,'Phodilus badius'):'উদয়ী বে প্যাঁচা'}
USED=set()
def stream():
    p=0; out=[]
    for l in open('wt.txt'):
        l=l.rstrip('\n')
        m=re.match(r'--p (\d+) (\d+)',l)
        if m: p,y=int(m[1]),int(m[2]); first=True; continue
        c=[x.strip().replace('⏎',' ') for x in l.strip(' ').split(' ¦ ')] if ' ¦ ' in l else [l.strip()]
        c=[re.sub(r'^¦ ?| ?¦$','',x).strip() for x in c]
        if any('বাংলাদেশ গেজেট' in x for x in c): continue
        d=[x for x in c if x!='·']
        if not any(d): continue
        if len(d)==4 and re.match('[০-৯]',d[0]):
            for (a,b),v in FIX.items():
                if a==p and d[3].startswith(b): d[1]=v; USED.add(b)
            d[1]=re.sub(r'(?<=[\u0980-\u09ff]) ?- ?(?=[\u0980-\u09ff])','-',re.sub(r' +,',',',d[1]))
        out.append((p,first,d,c)); first=False
    assert len(USED)==len(FIX),USED
    return out
if __name__=='__main__':
    S=stream(); from collections import Counter
    last=None; k=Counter()
    for p,f,d,c in S:
        e=[x for x in d if x]
        if len(e)==1 and not re.fullmatch('[০-৯]+',e[0]): k['head']+=1; 
        elif re.match('ক্রমিক|ক্র',e[0]): k['hdr']+=1; print('HDR',p,d)
        elif re.fullmatch('[০-৯]+[.।]?',d[0]):
            n=num(d[0].strip('.।')); k[len(d)]+=1
            if last is not None and n!=last+1: print('SEQ',p,last,'->',d)
            last=n
            if len(d) not in (3,4) or not all(d): print('ODD',p,d)
        else: print('???',p,f,d)
    print(k)
