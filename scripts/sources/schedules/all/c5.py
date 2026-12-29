"""words that are in the PDF but not in a finished batch: c5.py batch [min]"""
import pickle,re,sys,collections,glob,concurrent.futures as F
T='../t261/'; WD=re.compile('[\u0980-\u09ff]+|[A-Za-z]+|[0-9]+')
def f(a):
    s,secs=a; import gr,pymupdf
    from s1 import fixt
    n=len(gr.doc(s)[0]); out=[]
    body=' '.join([(y.get('mark')or'')+' '+y['text']+' '+' '.join(y.get('cells',[])) for x in secs for y in x[2]]+[q for x in secs for q in (x[3] or [])]); B=re.sub(r'\W','',body)
    for p in range(1,n+1):
        miss=0;tot=0;ex=[]
        for y,r in gr.words(gr.sp(s,p)):
            for a,b,t in r:
                for w in re.findall(r'\S+(?:\s+\S+){0,3}',fixt(t)):
                    k=re.sub(r'\W','',w)
                    if len(k)<4: continue
                    tot+=1
                    if k not in B: miss+=1; ex.append(w)
        out.append((p,tot,miss,ex))
    return s,out
if __name__=='__main__':
    g,L=pickle.load(open(T+sys.argv[1]+'.pkl','rb')); m=float(sys.argv[2]) if len(sys.argv)>2 else .25
    with F.ProcessPoolExecutor(6) as e:
        for s,o in e.map(f,[(s,L[s][1]) for s in g]):
            for p,t,k,ex in o:
                if t and k/t>m and k>4: print(s[:44],'p',p,f'{k}/{t}',' | '.join(ex[:5])[:170])
