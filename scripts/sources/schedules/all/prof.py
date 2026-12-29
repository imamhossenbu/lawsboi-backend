import json,sys,re,concurrent.futures as F
sys.path.insert(0,'.')
import pymupdf
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
def f(x):
    try:
        d=pymupdf.open(T+f"pdf/{x['slug']}~{x['k']}.pdf"); n=len(d); t=''.join(p.get_text() for p in d); im=sum(1 for p in d if p.get_images())
        fo=sorted({q[3].split('+')[-1] for p in d for q in p.get_fonts()}); v=0;h=0
        for p in d:
            for g in p.get_drawings()[:3000]:
                r=g['rect']; v+=r.width<2.5 and r.height>5; h+=r.height<2.5 and r.width>15
        return dict(x,pages=n,chars=len(t),img=im,fonts=fo,v=v,h_=h,bnu=len(re.findall('[\u0980-\u09ff]',t)),pua=len(re.findall('[\ue000-\uf8ff\ufffd]',t)),prod=(d.metadata or {}).get('producer','')[:30])
    except Exception as e: return dict(x,err=str(e))
if __name__=='__main__':
    L=json.load(open(T+'list.json'))
    with F.ProcessPoolExecutor(5) as e: R=list(e.map(f,L,chunksize=8))
    json.dump(R,open(T+'prof.json','w'),ensure_ascii=False)
    import collections
    print('err',[(r['slug'],r['err']) for r in R if 'err' in r]); R=[r for r in R if 'err' not in r]
    scan=[r for r in R if r['chars']<60*r['pages']]
    print('pages',sum(r['pages'] for r in R),'chars',sum(r['chars'] for r in R)); print('scan',[(r['slug'],r['pages'],r['chars']) for r in scan])
    print('tables',sum(r['v']>3 for r in R),'pages dist',collections.Counter(min(r['pages'],10) for r in R))
    c=collections.Counter(x for r in R for x in r['fonts']); print(c.most_common(60))
    print('big',[(r['slug'],r['pages'],r['chars'],r['v']) for r in sorted(R,key=lambda r:-r['chars'])[:50]])
