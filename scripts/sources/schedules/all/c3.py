"""compare every PDF's words with the prepared text; print what is missing"""
import pickle,json,re,sys,collections,concurrent.futures as F
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
WD=re.compile('[\u0980-\u09ff]+|[A-Za-z0-9]+')
def f(x):
    import rd,pymupdf
    i=f"{x['slug']}~{x['k']}"; d=pickle.load(open(T+f'fin/{i}.pkl','rb')); doc=pymupdf.open(T+f'pdf/{i}.pdf'); fo=rd.fonts_of(doc)
    raw='\n'.join(l[4] for p in doc for l in rd.lines(rd.spans(p,fo)))
    out=d['pre']+' '+' '.join(d['N'].values())+' '+' '.join(q[2] for q in d['log'])+' '+' '.join(d['unres'].values())+' '
    body=' '.join(y['text'] if y['t']=='p' else ' '.join(y['cells']) for s in d['secs'] for y in s[2]); body=re.sub('\x02\\d+\x03','',body)
    a=collections.Counter(WD.findall(raw)); b=collections.Counter(WD.findall(out+body)); flat=re.sub(r'\W','',out+body)
    mi={w:n-b[w] for w,n in a.items() if n>b[w] and (w not in flat or n-b[w]>max(2,.2*n)) and not re.fullmatch(r'[\d০-৯]{1,3}',w)}
    n=sum(mi.values()); L1=len(re.sub(r'\W','',raw)); L2=len(re.sub(r'\W','',re.sub('\x02\\d+\x03','',out)+body))
    return x['slug'],n,sum(a.values()),L1,L2,sorted(mi.items(),key=lambda q:-q[1])[:8]
if __name__=='__main__':
    L=json.load(open(T+'prof.json'))
    with F.ProcessPoolExecutor(6) as e: R=list(e.map(f,L,chunksize=6))
    json.dump(R,open(T+'cmp.json','w'),ensure_ascii=False)
    bad=[r for r in R if r[1]>3 or abs(r[3]-r[4])>.012*r[3]+12]; print('checked',len(R),'to look at',len(bad))
    for r in bad: print(r[0][:46],r[1],'/',r[2],'chars',r[3],r[4],str(r[5])[:130])
