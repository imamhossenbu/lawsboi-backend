from todo import *; import re,sys
n=int(sys.argv[1]); names=sys.argv[2:]
for r in todo():
    if names and not any(a in r[0] for a in names): continue
    if not names and (any(a.startswith(('rows','nosplit')) for a in r[2]) or r[1]>60): continue
    d=pickle.load(open(T+f'fin/{r[0]}~0.pkl','rb')); print('=='+r[0][:44],r[1],r[2],[q[2] for q in d['log'] if q[0]=='mode'],'side',sum(q[0]=='side' for q in d['log']))
    for s in d['secs']:
        o=[(('C' if y['cen'] else 'b' if y['b'] else '')+re.sub('\x02\\d+\x03','°',y['text'])) if y['t']=='p' else 'R:'+' | '.join(c[:20].replace('\n','⏎') for c in y['cells']) for y in s[2]]; o=[q[:46]+(f"…{len(q)}" if len(q)>46 else '') for q in o]
        print(s[0],s[1][:70],'::','¦'.join(o[:n]),'' if len(o)<=n else f'…({len(o)})…'+o[-1])
