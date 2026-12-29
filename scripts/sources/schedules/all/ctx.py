import pickle,re,sys
for i in ('1429-0','367-0','957-0'):
    its,N=pickle.load(open(f'a-{i}.pkl','rb')); n=0
    print('=====',i)
    for x in its:
        t=x['text'] if x['t']=='p' else ' | '.join(x['cells'])
        for m in re.finditer('\x02(\\d+)\x03',t):
            if m[1] not in N:
                n+=1
                if n<45: print(x['page'],m[1],repr(t[max(0,m.start()-45):m.end()+35]))
    for k,v in N.items():
        if k=='?' or i!='1429-0' and ('Fifth' in v): print('N',k,v[:400])
    ms=re.findall('\x02(\\d+)\x03',' '.join(x['text'] if x['t']=='p' else ' '.join(x['cells']) for x in its))
    for k in set(ms):
        if ms.count(k)>1 and k in N: print('dup',k,N[k][:200],[ (x['page'],(x.get('text') or '|'.join(x.get('cells')))[:120]) for x in its if '\x02'+k+'\x03' in (x['text'] if x['t']=='p' else ' '.join(x['cells']))])
