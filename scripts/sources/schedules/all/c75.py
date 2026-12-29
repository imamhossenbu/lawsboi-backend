import pickle,sys
from build import *
its=items(read('75-0',head=r'Criminal Procedure|\[?1898'),heads=[r'^Section\.? Offence',r'^[. ]*1 2 3 4|5 6 +8'],split=3)
pickle.dump(its,open('75.pkl','wb'))
bad=0
S=lambda t:re.sub(r'\x02\d+\x03|[\[\]]','',t).replace('\n',' ').strip()
for i,x in enumerate(its):
    if x['page']>118: break
    if x['t']!='r': 
        if x['page']>1: print(i,x['page'],x['t'],str(x.get('text') or x.get('cells'))[:150])
        continue
    c=[S(q) for q in x['cells']]
    if len(c)!=8: print(i,x['page'],'N',len(c),c); bad+=1; continue
    if re.match('CHAPTER',''.join(c)): print(i,x['page'],'CH',' '.join(q for q in c if q)); continue
    p=[]
    if not re.fullmatch(r'(\d+[A-Z]*\.?)?',c[0]): p.append(0)
    if not c[1] or not re.match(r'[A-Z]',c[1]) or not re.search(r'[.)\]]$',c[1]) and len(c[1])>40: p.append(1)
    if not re.fullmatch(r'Ditto\.?|(May|Shall not) arrest without( a)? warrant\.?|According as.*',c[2]): p.append(2)
    if not re.fullmatch(r'Ditto\.?|Warrant\.?|Summons\.?|According.*',c[3]): p.append(3)
    if not re.fullmatch(r'Ditto\.?|(Not )?[Bb]ailable\.?|According.*',c[4]): p.append(4)
    if not re.fullmatch(r'Ditto\.?|(Not )?[Cc]ompoundable\.?|According.*|Compoundable (when|with|by) .*',c[5]): p.append(5)
    if not re.fullmatch(r'Ditto\.?|\*?(Imprisonment|Fine|Death|Transportation|Rigorous|Simple|The same|Punishment|Same|Whipping|Forfeiture).*[.ay]',c[6]): p.append(6)
    if not re.fullmatch(r'Ditto\.?|(Court|Any|Metropolitan|Chief|The Court|Magistrate|Same|Presidency|Tribunal|Judicial).*',c[7]): p.append(7)
    if p: bad+=1; print(i,x['page'],'!',p,'|'.join([c[0]]+[c[k][:90] for k in p if k]))
print(bad,sum(1 for x in its if x['t']=='r' and x['page']<119))
print(' '.join(S(x['cells'][0]) for x in its if x['t']=='r' and x['page']<119 and S(x['cells'][0])))
