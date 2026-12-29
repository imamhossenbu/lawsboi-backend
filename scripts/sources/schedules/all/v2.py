import pickle,json,re,sys
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
L=json.load(open(T+'prof.json')); ns=[]; tx=lambda i:re.sub('\x02\\d+\x03','',i['text'] if i['t']=='p' else 'T:'+' | '.join(i['cells']))
tot=0;n1=0
for x in L:
    d=pickle.load(open(T+f"out/{x['slug']}~{x['k']}.pkl",'rb'))
    if not d['secs']: ns.append((x['slug'][:45],x['pages'],[tx(i)[:50] for i in d['pre'][:4]]))
    tot+=len(d['secs']); n1+=len(d['secs'])==1
print('no split',len(ns)); [print(*q) for q in ns]
print('sections',tot,'single',n1)
