"""amending schedules printed as Year|No.|Short title|Amendments -> a heading per amended law and its amendments below"""
import re,sys,eng
from gr import doc,sp,words,fixt
from rot import rsp
from hand import H,P
NT=re.compile('\x02(\\d+)\x03')
MK=re.compile(r'^(\[?(?:\d{1,3}(?:-?[A-Z])?|[০-৯]{1,3})[.।]|\[?\((?:[a-z]{1,2}|[ivxl]+|[A-Z]{1,2}|\d{1,2}[A-Z]?|[ক-হঅ-ঔ]{1,2})\)|\*+)\s*(?=\S)')
def cols(lines,xs,notes,para,page):
    """-> [(y,[cell text per column])], bottom notes taken out"""
    seen=set(); out=[]; foot=None
    for y,r in lines:
        t=' '.join(c for *_,c in r); m=NT.match(t)
        if m and (m[1] in seen or foot is not None and r[0][0]<xs[0]+30): foot=m[1]; notes[foot]=t[m.end():].strip(); continue
        if foot is not None: notes[foot]=(notes[foot]+' '+t).strip(); continue
        seen|=set(NT.findall(t)); c=[[] for _ in xs]
        for a,b,s in r:
            k=max([i for i,x in enumerate(xs) if x<=a+2] or [0]); c[k].append((a,b,s))
        out.append((y,c))
    return out
def build(pages,notes,para=15.6):
    """pages: [(lines,xs)] with xs of the 4 columns"""
    o=[]; cur=None; ly=None; first=True; pend=''
    for lines,xs in pages:
        L=cols(lines,xs,notes,para,0); ly=None
        L=[(y,c) for y,c in L if not(re.match(r'(Year|1$)',' '.join(s for *_,s in c[0]).strip()) and re.search(r'(No\.|2)',' '.join(s for *_,s in c[1])))]
        for y,c in L:
            yr,no,ti,am=[re.sub(r'\s+',' ',' '.join(s for *_,s in q)).strip() for q in c]
            if yr in('.',','): yr=''
            m_=re.match(r'^(\S*\d{4}\]?)\s+(\S.*)$',yr)
            if m_: yr,no=m_[1],(m_[2]+' '+no).strip()
            if yr and not re.fullmatch(r'(?:\x02\d+\x03|[\[\s])*\d{4}\]?',yr):
                if not re.fullmatch(r'(?:\x02\d+\x03|\s)+',yr): print('YEAR?',y,yr,no,ti,am[:40])
                else: pend=yr; yr=''
            if yr: cur=[pend+yr,no,ti,[]]; pend=''; o.append(cur)
            elif cur is None: print('LOST',y,yr,no,ti,am[:50]); continue
            else:
                if no: cur[1]=(cur[1]+' '+no).strip()
                if ti: cur[2]=eng.glue(cur[2],ti) if cur[2] else ti
            if am:
                b=cur[3]; x=c[3][0][0]; m=MK.match(NT.sub('',am))
                if re.fullmatch(r'(?:\x02\d+\x03|\s)+',am): pend_a=am; b.append([am,x,True]); ly=None; continue
                if b and b[-1][2]: b[-1][0]+=am; b[-1][1]=x; b[-1][2]=False
                elif not b or (ly is not None and y-ly>para) or (ly is None and (m or re.search(r'[.;:\-—”।]$',b[-1][0]) and am[0] in '“"([')) : b.append([am,x,False])
                else: b[-1][0]=eng.glue(b[-1][0],am)
                ly=y
    return o
def blocks(o):
    B=[];
    for yr,no,ti,am in o:
        B.append(H(f'{ti} ({yr} · {no})' if False else f'{ti} — {no} of {yr}'))
        for t,x,_ in am:
            lead=''.join(re.findall('^(?:\x02\\d+\x03)+',t)); u=t[len(lead):]; m=MK.match(u)
            B.append(P(lead+u[m.end():],m[1],'clause' if '(' in m[1] else 'para') if m else P(t))
    return B
