"""read every remaining PDF -> t261/raw/<slug>.pkl: items, notes, warnings"""
import json,sys,re,pickle,os,time,concurrent.futures as F,traceback,io,contextlib
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
def f(x):
    import eng,build,rd,pymupdf
    eng.D=T; eng.VOC.clear(); i=f"{x['slug']}~{x['k']}"; t=time.time(); w=io.StringIO()
    try:
        with contextlib.redirect_stdout(w): pg=eng.read(i); its=build.items(pg)
        N={}; [N.update(p['notes']) for p in pg]
        d=pymupdf.open(T+f'pdf/{i}.pdf'); fo=rd.fonts_of(d)
        # borderless columns: lines with a gap of over 3 letters' width inside, several times
        gaps=[]
        for p in pg:
            c=0
            for l in p['lines']:
                ss=sorted([s for s in p['spans'] if abs(s[0]-l['y'])<2.5 and s[4].strip()],key=lambda s:s[1])
                if any(b[1]-a[2]>22 for a,b in zip(ss,ss[1:])) and l['x0']<l['x1']-100: c+=1
            gaps.append(c)
        pickle.dump(dict(items=its,N=N,gaps=gaps,grid=[len(build.grid(p)) if p['v'] else 0 for p in pg],unres=[p['page'] for p in pg if '?' in p['notes']],fonts={k:getattr(v,'__name__',str(v)) for k,v in fo.items()},base=pg[0]['base']),open(T+f'raw/{i}.pkl','wb'))
        return i,None,time.time()-t
    except Exception as e: return i,traceback.format_exc()[-500:],time.time()-t
if __name__=='__main__':
    os.makedirs(T+'raw',exist_ok=True); L=json.load(open(T+'prof.json')); L.sort(key=lambda r:-r['pages'])
    if len(sys.argv)>1: L=[r for r in L if r['slug'] in sys.argv[1:]]
    t=time.time()
    with F.ProcessPoolExecutor(6) as e: R=list(e.map(f,L))
    print(round(time.time()-t),'s'); bad=[r for r in R if r[1]]; print('failed',len(bad)); [print(b[0],b[1][-220:]) for b in bad[:8]]; print('slow',[(r[0],round(r[2])) for r in sorted(R,key=lambda r:-r[2])[:4]])
