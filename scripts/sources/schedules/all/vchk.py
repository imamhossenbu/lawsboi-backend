from vb8 import *
import sys
SEG={'1a':((1,400),(20,520),3),'2a':((24,380),(61,380),4),'2b':((61,400),(66,340),4),'2c':((66,420),(68,300),4),'3a':((69,200),(76,500),4),'3b':((76,505),(78,115),4),'3c':((78,130),(80,100),4),'3d':((80,110),(81,105),4),'3e':((81,120),(81,236),4),'3f':((81,240),(83,105),4),'3g':((83,124),(85,390),4),'3h':((85,393),(85,700),4)}
if __name__=='__main__':
  for nm in sys.argv[1:]:
    a,b,k=SEG[nm]; log=[]; it=[(p,v) for p,y,kk,v in span(a,b) if kk=='T']
    h,n,r=table(it,k,log); print('=====',nm,len(r))
    cur=set()
    for x in r:
        hd=re.findall(r'(\d\d)\.(\d\d)',bare(x[0])); cs=re.findall(r'(\d{4})\.\d\d',x[1])
        if hd: cur={u+v for u,v in hd}
        if cs and not ('থেকে' in x[0] or 'হইতে' in x[0]) and any(c not in cur for c in cs): print('CODE',[q[:110] for q in x])
        if k==4 and not x[3]: print('NORATE',[q[:90] for q in x])
        if not x[2] and '***' not in x[0]: print('NODESC',[q[:90] for q in x])
    if nm in('1a','2a'):
        for p,t,q in log: print('JOIN',p,[z[-45:] for z in q],'+',[z[:45] for z in t])
    else:
        for x in r: print('   ',[re.sub('\x02(\\d+)\x03',r'{\1}',q)[:330] for q in x])
