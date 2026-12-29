"""tables whose head alone is ruled: a new row where the gap between lines grows or a new degree begins"""
import re,sys,rt
from gr import sp,fixt,doc
import eng
DEG=re.compile(fixt('^(ডক্টর|ডক্টরেট|মাস্টার|ব্যাচেলর|ফেলো|মেম্বার|ডিপ্লোমা|লাইসেন্স|সার্টিফিকেট|পোস্ট|-?ঐ-?$)'))
def med(slug,p,y0,y1,xs,k=1.22,deg=DEG,dbg=0):
    S=[s for s in sp(slug,p,y0,y1)]
    L=[]
    for s in sorted(S,key=lambda s:s[0]):
        if L and s[0]-L[-1][0]<=4.5: L[-1][1].append(s)
        else: L.append([s[0],[s]])
    rows=[];last=None
    gaps=[b[0]-a[0] for a,b in zip(L,L[1:])]; base=min([g for g in gaps if g>8] or [13])
    for y,ss in L:
        c=[[] for _ in xs]; bold=False
        for s in ss:
            i=max(j for j,x in enumerate(xs) if (s[1]+min(6,(s[2]-s[1])/2))>=x or j==0); c[i].append(s)
        t=[]
        for q in c:
            l=eng.mklines(q,11) if q else []; t.append(fixt(' '.join(re.sub('\x02\\d*\x03','',z['t']) for z in l)).strip())
        bold=bool(c[0]) and all('Bold' in s[6] for s in c[0] if s[4].strip())
        gap=(y-last) if last else 99; prev=rows[-1] if rows else None
        new=gap>k*base or (t[1] and deg.match(t[1]) and not(prev and prev['c'][1].endswith((fixt('এবং'),fixt('এন্ড'),fixt('ও')))) ) or (bold and not prev['b'])
        if prev and not new:
            for i,x in enumerate(t):
                if x: 
                    o=prev['c'][i]; prev['c'][i]=(o+('\n' if i==0 and prev['b'] and not bold else ' ')+x) if o else x
            if not bold and t[0]: prev['b']=False
        else: rows.append(dict(c=t,b=bold,y=y))
        last=y
    return rows
if __name__=='__main__':
    sl=sys.argv[1]
    for a in sys.argv[2:]:
        p,y0,y1,*xs=map(float,a.split(',')); print('--p',int(p))
        for r in med(sl,int(p),y0,y1,xs): print(round(r['y']),'B' if r['b'] else ' ',' ¦ '.join(x.replace('\n','⏎') for x in r['c']))
