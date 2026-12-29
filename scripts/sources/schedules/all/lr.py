from amd import *
s='law-reforms-ordinance-1978'
def lr(notes):
    pg=[]
    for p in range(1,47):
        W=[(y,r) for y,r in words(rsp(s,p)) if y>(160 if p==1 else 138)]
        W=[(y,r) for y,r in W if fixt(r[0][2])!='']
        am={1:138,45:106,46:104}.get(p,90)
        ys=[r for y,r in W if r[0][0]<30]
        if ys and p not in(1,45,46): print(p,[[c for *_,c in r][:3] for r in ys])
        pg.append((W,[-90,-25,24,am]))
    return build(pg,notes)
if __name__=='__main__':
    N={}; o=lr(N); print(N)
    for y,n,t,a in o:
        print('##',y,n,t,len(a))
        for q in a: print('   ',q[0][:int(sys.argv[1])])
