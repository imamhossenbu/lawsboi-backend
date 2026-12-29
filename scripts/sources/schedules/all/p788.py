import pickle
from build import *
P=read('788-0',head=r'কোম্পানী আইন, ১৯৯৪|কোম্পানী আইন,$')
for p in P:
    n=p['page']; p['lines']=[l for l in p['lines'] if not(l['y']<136 and re.search(r'কোম্পানী আইন,|^\d{3}$',l['t']))]
    p['spans']=[s for s in p['spans'] if s[0]>136]
    vt=None
    if 25<=n<=33:
        x={25:360,26:436,27:434,28:363,29:433,30:431,31:375,32:430,33:421}[n]
        vt=(195 if n==25 else 126,480 if n==33 else 760,[x],'fee')
    elif 50<=n<=57: vt=({50:270}.get(n,169 if n%2 else 159),270 if n==57 else 760,[{50:358,51:292,52:339,53:292,54:362,55:286,56:362,57:292}[n]],'two')
    elif 60<=n<=69: vt=({60:382}.get(n,169 if n%2 else 159),760,[{60:368,61:298,62:368,63:287,64:368,65:304,66:368,67:304,68:368,69:321}[n]],'two')
    elif 91<=n<=112:
        s=sorted({(round(a),round(b)) for y,a,b in p['h'] if y<235 and y>110 and b-a>30})
        xs=[191,334,450,556]
        vt=(312 if n==91 else 140,560,xs,'num')
        if n>91: p['lines']=[l for l in p['lines'] if l['y']>140]; p['spans']=[s for s in p['spans'] if s[0]>140 and s[1]<690]
    elif n in(115,116): vt=(495,700,[154,277,346,407],'lines') if n==115 else (175,572,[154,277,346,407],'lines')
    if vt: p['vt']=[vt]
    if 51<=n<=56 or 61<=n<=69 or n==116: p['lines']=[l for l in p['lines'] if l['y']>vt[0]]
its=items(P)
pickle.dump(its,open('788.pkl','wb'))
show(its,w=900000)
