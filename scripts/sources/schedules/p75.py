import pickle
from build import *
its=items(read('75-0',head=r'Criminal Procedure|\[?1898'),heads=[r'^(\W*\d )?Section ?\.?',r'^[. ]*1 2 3 4|5 6 +8'],split=3)
Z='\x02\\d+\x03'
def plain(t): return re.sub(Z+r'|[\[\]]','',t).replace('\n',' ').strip()
out=[]
def head(t,pg): out.append(dict(t='p',text=re.sub(r'\s+',' ',t).strip(),b=True,cen=True,page=pg,x=0,size=8))
for x in its:
    if x['page']>118 or x['t']=='p': out.append(x); continue
    if x['t']=='h': 
        if x['page']==1: out.append(x)
        continue
    c=x['cells']
    if len(c)==9 and x['page']==115: 
        if not c[3]: c=c[:3]+c[4:]
    j=' '.join(q for q in c if q).replace('\n',' ')
    m=re.match(r'^(CHAPTER .*|\(?Of [A-Z][\w ,;:.-]*\)?|FFENCES.*)$',re.sub(r'\s+',' ',j))
    if m and not any(re.search('Ditto|arrest',q) for q in c): head(j,x['page']); continue
    if len(c)!=8: out.append(dict(x,cells=c)); continue
    heads=[]
    for k in range(1,8):
        m=re.search(r'\s*(CHAPTER [XVI]+A?\s?\..*|\(?Of (?:[A-Z]\w+)(?:[ ,;]+(?:and|of|or|to|the|[A-Z][\w-]+|-))*\)?)$',c[k].replace('\n',' '))
        if m and k in(1,2,3): heads.append(m[1]); c[k]=c[k].replace('\n',' ')[:m.start()].strip()
        elif heads and re.search(r'\s([A-Z]{4,}[A-Z ]*)$',c[k].replace('\n',' ')): m=re.search(r'\s([A-Z]{4,}[A-Z ]*)$',c[k].replace('\n',' ')); heads.append(m[1]); c[k]=c[k].replace('\n',' ')[:m.start()].strip()
    pr=next((o for o in reversed(out) if o['t']=='r'),None)
    if pr and len(pr['cells'])==8:
        for k in (1,2,6,7):
            t=c[k].replace('\n',' ')
            m=re.match(r'^((?:contd)?[a-z][^.]*(?:\.\]?|$))\s*(?=[A-Z\[\x02(]|$)',t)
            if m and (k!=2 or pr['cells'][2] and not pr['cells'][2].endswith('.')) and pr['cells'][k] and not re.search(r'\.\]?$',plain(pr['cells'][k])): pr['cells'][k]=heal(glue(pr['cells'][k].replace('\n',' '),m[1])); c[k]=t[m.end():].strip()
    if any(c): out.append(dict(x,cells=c))
    if heads: head(' '.join(heads),x['page'])
# "If" left at the end of the row above
R=[o for o in out if o['t']=='r' and len(o['cells'])==8]
for a,b in zip(R,R[1:]):
    if re.search(r'\. If$',a['cells'][1]) and re.match('[a-z]',b['cells'][1]): a['cells'][1]=a['cells'][1][:-3]; b['cells'][1]='If '+b['cells'][1]
try: from fix75 import fix; out=fix(out)
except ImportError: pass
pickle.dump(out,open('75.pkl','wb'))
S=plain; bad=0
for i,x in enumerate(out):
    if x['page']>118: break
    if x['t']!='r':
        if x['page']>1: print(i,x['page'],x['t'],str(x.get('text') or x.get('cells'))[:150])
        continue
    c=[S(q) for q in x['cells']]
    if len(c)!=8: print(i,x['page'],'N',len(c),c); bad+=1; continue
    p=[]
    if not re.fullmatch(r'(\d+[A-Z]*\.?( contd\.)?)?',c[0]): p.append(0)
    if not c[1] or not re.match(r'[A-Z(]',c[1]) or not re.search(r'[.)]$',c[1]) and len(c[1])>40 or re.search(r'\. [A-Z][a-z]',c[1]): p.append(1)
    if not re.fullmatch(r'Ditto\.?|(May|Shall not) arrest without( a)? warrant\.?|According as.*|May arrest without warrant,? if arrest for the offence.*but not otherwise\.',c[2]): p.append(2)
    if not re.fullmatch(r'Ditto\.?|Warrant\.?|Summons\.?|According.*',c[3]): p.append(3)
    if not re.fullmatch(r'Ditto\.?|(Not )?[Bb]ailable\.?|According.*',c[4]): p.append(4)
    if not re.fullmatch(r'Ditto\.?|(Not )?[Cc]ompoundable\.?|According.*|Compoundable (when|with|by) .*',c[5]): p.append(5)
    if not re.fullmatch(r'Ditto\.?|\*?(Imprisonment|Fine|Death|Transportation|Rigorous|Simple|The same|Punishment|Same|Whipping|Forfeiture)[^.]*\.?|Fine of.*|.*1,000 Taka.*both\.',c[6]) or not re.search(r'(\.|Ditto)$',c[6]) and len(c[6])>30: p.append(6)
    if not re.fullmatch(r'Ditto\.?|(Court|Any|Metropolitan|Chief|The Court|Magistrate|Same|Presidency|Tribunal|Judicial).*',c[7]) or re.search(r'\. [A-Z]',c[7]): p.append(7)
    if p: bad+=1; print(i,x['page'],'!',p,'|'.join([c[0]]+[c[k][:230] for k in p if k]))
print(bad)
