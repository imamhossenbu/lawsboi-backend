from s1 import *
R=json.load(open(T+'fin.json')); HOLD=set('''agricultural-debtors-act-1935 bank-company-act-1991 bangladesh-industrial-development-corporation-dissolution-order-1972 kazis-act-1880 bangladesh-unani-and-ayurvedic-practitioners-ordinance-1983 bangladesh-red-crescent-society-order-1973 chittagong-hill-tracts-laws-no-ii-regulation-1952 chittagong-hill-tracts-tariff-and-customs-regulation-1951 chittagong-hill-tracts-laws-regulation-1950 chittagong-hill-tracts-laws-regulation-1952 apbn-2026 prisoners-act-1900 carriers-act-1865 bangladesh-nursing-and-midwifery-council-act-2016 animal-diseases-act-2005 bangladesh-insurance-nationalisation-order-1972'''.split())
g=[]
for r in R:
    q=[a for a in r[2] if not a.startswith('unk')]
    if q or r[0] in HOLD or r[0].startswith('chittagong-hill-tracts'): continue
    prep(r[0]); g.append(r[0])
sh={s:set(zip(*[re.findall(r'\w+',alltext(s))[i:] for i in range(6)])) for s in g}
print(len(g),'sections',sum(len(LAWS[s][1]) for s in g),'blocks',sum(len(x[2]) for s in g for x in LAWS[s][1]))
for i,a in enumerate(g):
    for b in g[:i]:
        if sh[a] and sh[b] and len(sh[a]&sh[b])>.6*min(len(sh[a]),len(sh[b])) and not('university' in a and 'university' in b): print('SAME',a,b)
for s in g:
    if 'university' in s or 'hill-district' in s: 
        n=[y for x in LAWS[s][1] for y in x[2]]; print(s[:44],[x[1][:60] for x in LAWS[s][1]],len(n),'heads',sum(y['kind']=='head' for y in n),'long',max(len(y['text']) for y in n),'dup',[k for k,v in collections.Counter(y['text'] for y in n if len(y['text'])>120).items() if v>1][:1])
pickle.dump((g,LAWS),open(T+'batch1.pkl','wb'))
