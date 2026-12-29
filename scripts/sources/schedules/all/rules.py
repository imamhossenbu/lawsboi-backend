from rd import *
for i,ps in (('75-0',(5,50,119,125)),('88-0',(1,9,30)),('367-0',(1,3,16)),('957-0',(1,12)),('952-0',(1,9,13)),('1429-0',(1,18,40)),('77-0',(1,3,20)),('21-0',(1,3,13)),('788-0',(1,60,90,100)),('1025-0',(1,8)),('938-0',(1,2)),('914-0',(1,)),('462-0',(1,2))):
    d=pymupdf.open(D+f'pdf/{i}.pdf')
    for n in ps:
        p=d[n-1]; r=p.rect; h=[];v=[]
        for g in p.get_drawings():
            b=g['rect']
            if b.width>20 and b.height<2.5: h.append((round(b.y0),round(b.x0),round(b.x1)))
            elif b.height>8 and b.width<2.5: v.append((round(b.x0),round(b.y0),round(b.y1)))
        print(i,n,(round(r.width),round(r.height)),'h',sorted(set(h))[:9],len(h),'v',sorted(set(v))[:9],len(v))
