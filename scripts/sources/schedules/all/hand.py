"""hand made parts: position tables and splitting of schedules that ran together"""
import re
from gr import grid,show,words,sp
def H(t): return {'kind':'head','text':t}
def P(t,m=None,k='para',n=None):
    d={'kind':k,'text':t}
    if m: d['mark']=m
    if n: d['notes']=n
    return d
def R(rows,head=1):
    return [{'kind':'row','text':' | '.join(q.replace('\n',' ') for q in c if q),'cells':list(c),**({'head':True} if i<head else {})} for i,c in enumerate(rows)]
def slug(L,a):
    m=[s for s in L if s.startswith(a)]; assert len(m)==1,(a,m); return m[0]
def setlaw(L,s,secs):
    """secs: [(title,blocks,notes)]"""
    p,o=L[s]; L[s]=(p,[(f's{i}',t,b,n or [],None) for i,(t,b,n) in enumerate(secs,1)])
def cut(L,s,n,at):
    """split section n at block index `at` list -> new sections with titles [(i,title,blocks or None)]"""
    p,o=L[s]; out=[]
    for x in o:
        if x[0]!=n: out.append((x[1],x[2],x[3])); continue
        idx=[a[0] for a in at]+[len(x[2])]; out.append((x[1],x[2][:idx[0]],x[3]))
        for k,a in enumerate(at): out.append((a[1],a[2] if a[2] is not None else x[2][a[0]:idx[k+1]],[]))
    setlaw(L,s,out)
def union(L):
    s=slug(L,'local-government-union'); b=L[s][1][1][2]
    i=[k for k,y in enumerate(b) if re.match('তৃতী.{1,3} তফসিল',y['text'])][0]; j=[k for k,y in enumerate(b) if y['text'].startswith('চতুর্থ তফসিল')][0]
    rows=grid('local-government-union',4,[0,122,240],185,600,start=0)
    t3=[H('তৃতীয় তফসিল'),H('(ধারা ৬৩ দ্রষ্টব্য)'),H('সরকারি কর্মকর্তা ও কর্মচারীদের ইউনিয়ন পরিষদে হস্তান্তরে সরকারের ক্ষমতা')]+R([['ক্রমিক নং','মন্ত্রণালয়/বিভাগের নাম','ইউনিয়ন পরিষদের নিকট হস্তান্তরযোগ্য সরকারের দপ্তর ও কার্যাবলী']]+rows)
    r=b[j+1:]; t4=[H('চতুর্থ তফসিল'),H('(ধারা ৬৫ হইতে ৭০ দ্রষ্টব্য)')]+r
    cut(L,s,'s2',[(i,'সরকারি কর্মকর্তা ও কর্মচারীদের ইউনিয়ন পরিষদে হস্তান্তরে সরকারের ক্ষমতা (তৃতীয় তফসিল)',t3),(j,'ইউনিয়ন পরিষদ কর্তৃক আরোপণীয় কর, রেইট, টোল, ফিস (চতুর্থ তফসিল)',t4)])
