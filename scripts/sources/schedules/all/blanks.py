"""put the empty places of printed forms back into prepared blocks: blanks(blocks, slug, pages)"""
import difflib,re
from gr import doc
BL='________'
def toks(slug,pages,g=14,y0=125,y1=705):
    d,_=doc(slug); o=[]
    for p in pages:
        L=[]
        for w in sorted(d[p-1].get_text('words'),key=lambda w:(w[3],w[0])):
            if not y0<w[3]<y1 or w[3]-w[1]>22: continue
            if L and abs(L[-1][0]-w[3])<=3.5: L[-1][1].append(w)
            else: L.append([w[3],[w]])
        if not L: continue
        L0=min(w[0] for _,r in L for w in r); R0=max(w[2] for _,r in L for w in r); short=False
        for _,r in L:
            r.sort(key=lambda w:w[0]); lead=r[0][0]>L0+34
            for i,w in enumerate(r):
                b=(short or lead) if i==0 else w[0]-r[i-1][2]>g
                o.append((w[4],b,i==0))
            short=r[-1][2]<R0-24
    return o
n=lambda t:re.sub(r'\W','',t).lower()
def blanks(bl,slug,pages,skip=()):
    T=[t for t in toks(slug,pages) if n(t[0]) or t[0] in(',','.')]
    D=[];
    for k,y in enumerate(bl):
        if y['kind'] in('head','row'): continue
        for i,w in enumerate(y['text'].split(' ')): D.append((w,k,i))
    sm=difflib.SequenceMatcher(None,[n(t[0]) or t[0] for t in T],[n(w[0]) or w[0] for w in D],autojunk=False); put={}
    for a,b,c in sm.get_matching_blocks():
        for j in range(c):
            w,k,i=D[b+j]
            if T[a+j][1] and i>0: put.setdefault(k,set()).add(i)
    c=0
    for k,s in put.items():
        W=bl[k]['text'].split(' '); o=[]
        for i,w in enumerate(W):
            if i in s and not(W[i-1] in('is','the','a') and w in('due','justly')) and w not in('…','..','….') and W[i-1] not in('…','..','….'): o.append(BL); c+=1
            o.append(w)
        bl[k]['text']=' '.join(o)
    return c
