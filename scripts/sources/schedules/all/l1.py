import sys,eng
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'; eng.D=T
for a in sys.argv[1:]:
    s,p=a.split(':'); pg=eng.read(s+'~0')[int(p)-1]
    print('==',s,p,'base',pg['base'],'w',pg['w'],'foot',pg['foot'])
    for l in pg['lines'][:22]:
        ss=sorted([q for q in pg['spans'] if abs(q[0]-l['y'])<3 and q[4].strip()],key=lambda q:q[1])
        print(round(l['y']),round(l['x0']),round(l['x1']),round(l['size'],1),'B' if l['b'] else ' ',l['t'][:70],[(round(q[1]),round(q[2]),round(q[3],1),q[6][-12:]) for q in (ss[:1]+ss[-1:])])
