"""forms: like txt() but wide gaps in a line are blanks to be filled in; centred lines are headings"""
from gr import *
from hand import H,P
import eng
BL='________'
MKF=re.compile(r'^(\((?:[a-z]|[ivx]+|\d)\)|\d{1,2}\.)\s+(?=\S)')
def fl(s,p,a,b,g=13):
    W=[(y,r) for y,r in words(sp(s,p,a,b)) if not re.fullmatch(r'[_\W]*',''.join(t for *_,t in r)) or '*' in ''.join(t for *_,t in r)]
    if not W: return [],0,0
    L0=min(r[0][0] for y,r in W); R0=max(r[-1][1] for y,r in W); out=[]
    for y,r in W:
        t=r[0][2]
        for u,v in zip(r,r[1:]): t+=(f' {BL} ' if v[0]-u[1]>=g else ' ')+v[2]
        t=t.strip(); mid=abs((r[0][0]-L0)-(R0-r[-1][1]))<14 and r[0][0]>L0+22
        out.append((y,r[0][0],r[-1][1],t,mid))
    return out,L0,R0
def ftxt(s,rs,g=13):
    o=[];pend=False;ly=None;lp=None
    for p,a,b in rs:
        W,L0,R0=fl(s,p,a,b,g)
        for y,x0,x1,t,mid in W:
            gap=(y-ly) if lp==p else 13; m=MKF.match(t)
            if mid: o.append(H(t)); pend=False
            else:
                low=re.match(r'[a-z,;]',t); lead=x0>L0+32 and low
                if lead: t=BL+' '+t
                new=not pend or m or (gap>17 and not low) or (x0>L0+15 and not low)
                if new:
                    if pend==2 and re.search(r'\w$',o[-1]['text']): o[-1]['text']+=' '+BL
                    o.append(P(t[m.end():],m[1],'clause' if m[1][0]=='(' else 'para') if m else P(t))
                else:
                    if pend==2 and not lead and not o[-1]['text'].endswith('-'): o[-1]['text']+=' '+BL
                    o[-1]['text']=eng.glue(o[-1]['text'],t)
                pend=2 if x1<R0-22 else 1
            ly=y;lp=p
    if o and pend==2 and re.search(r'[a-z]$',o[-1]['text']): o[-1]['text']+=' '+BL
    return o
if __name__=='__main__':
    for p in range(int(sys.argv[2]),int(sys.argv[3])+1):
        print('--',p)
        for y in ftxt(sys.argv[1],[(p,125,615)]): print(y['kind'][0],y.get('mark',''),y['text'])
