from eng import *
for i,ps in (('1429-0',(9,20,21,23,25,35,39,56)),('367-0',(3,)),('957-0',(7,8))):
    d=pymupdf.open(f'pdf/{i}.pdf'); f=fonts_of(d)
    for n in ps:
        h,v=rules(d[n-1]); print(i,n,'H',[(round(y),round(a),round(b)) for y,a,b in h if 60<b-a<200][-5:],'V',[(round(x),round(a),round(b)) for x,a,b in v][-3:])
        if i!='1429-0':
            for l in mklines([s for s in spans(d[n-1],f)],10,n):
                if '\x02' in l['t'] : print('   ',round(l['y']),repr(l['t'])[:150])
