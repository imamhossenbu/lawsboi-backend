import sys,importlib,re,collections
from eng import read
from build import tidyb
from mk import LAWS
importlib.import_module(sys.argv[1])
M={'stamp-act-1899':'77-0','court-fees-act-1870':'21-0','limitation-act-1908':'88-0','constitution-1972':'367-0','constitution-1972-bangla':'957-0','labour-act-2006':'952-0','income-tax-act-2023':'1429-0','mobile-court-act-2009':'1025-0','village-courts-act-2006':'938-0','anti-corruption-commission-act-2004':'914-0','special-powers-act-1974':'462-0','companies-act-1994':'788-0','crpc-1898':'75-0'}
from allp import H
f=lambda t:re.findall(r'[A-Za-z]{3,}|[\u0980-\u09ff]{3,}|\d{2,}',re.sub('\x02\\d+\x03','',tidyb(t)).replace('-',' ').replace('–',' '))
for s in LAWS:
    if len(sys.argv)>2 and s not in sys.argv[2:]: continue
    a=collections.Counter()
    for p in read(M[s],head=H.get(M[s])):
        for l in p['lines']: a.update(f(l['t']))
    b=collections.Counter()
    for sec in LAWS[s][1]:
        for x in sec[2]: b.update(f(' '.join(x['cells']) if x['kind']=='row' else x.get('mark','')+' '+x['text']))
    m=a-b; n=b-a
    print('==',s,'pdf',sum(a.values()),'ours',sum(b.values()),'\n  missing',sum(m.values()),dict(m.most_common(45)),'\n  extra',sum(n.values()),dict(n.most_common(30)))
