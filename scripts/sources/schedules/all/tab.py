from rd import *
from concurrent.futures import ProcessPoolExecutor
def go(i):
    d=pymupdf.open(D+f'pdf/{i}.pdf'); o=[]
    import collections; c=collections.Counter(); sz=collections.Counter()
    for n,p in enumerate(d):
        if n>=40: break
        try:
            for t in p.find_tables().tables: c[(t.col_count)]+=1; o.append((n+1,t.row_count,t.col_count))
        except Exception as e: o.append(str(e)[:40])
        for b in p.get_text('dict')['blocks']:
            for l in b.get('lines',[]):
                for s in l['spans']: sz[round(s['size'],1)]+=len(s['text'])
    return i,len(d),dict(c),o[:14],sz.most_common(4)
if __name__=='__main__':
    with ProcessPoolExecutor(5) as e:
        for r in e.map(go,['75-0','88-0','367-0','957-0','952-0','1429-0','77-0','21-0','788-0','1025-0','938-0','914-0','462-0']): print(*r)
