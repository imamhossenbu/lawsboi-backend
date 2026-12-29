import csv,json,subprocess,concurrent.futures as F,os,time
r=[x for x in csv.reader(open('/Volumes/ADATA SE880/Projects/Personal/law/missing-schedules.csv',encoding='utf-8-sig'))][1:]
done={'crpc-1898','constitution-1972','constitution-1972-bangla','labour-act-2006','limitation-act-1908','companies-act-1994','anti-corruption-commission-act-2004','court-fees-act-1870','income-tax-act-2023','mobile-court-act-2009','special-powers-act-1974','stamp-act-1899','village-courts-act-2006'}
L=[]
for x in r:
    if x[0]!='মূল আইন': continue
    s=x[6].rsplit('/',1)[-1]
    if s in done: continue
    for k,u in enumerate(x[5].split(' ; ')): L.append(dict(slug=s,k=k,url=u.strip(),bn=x[1],en=x[2],year=x[3],views=int(x[4] or 0)))
json.dump(L,open('list.json','w'),ensure_ascii=False,indent=0); print(len(L),len({x['slug'] for x in L}))
def g(x):
    p=f"pdf/{x['slug']}~{x['k']}.pdf"
    if os.path.exists(p) and os.path.getsize(p)>500: return
    assert x['url'].startswith(('http://bdlaws.minlaw.gov.bd/','https://bdlaws.minlaw.gov.bd/')),x['url']
    u=x['url'].replace(' ','%20'); 
    c=subprocess.run(['curl','-sfL','-m','60','--retry','1','-o',p,u]).returncode
    if c: return (x['slug'],c,u)
t=time.time()
with F.ThreadPoolExecutor(5) as e: bad=[b for b in e.map(g,L) if b]
print(time.time()-t,'bad',bad)
