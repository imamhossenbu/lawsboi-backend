import pickle,sys
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
for a in sys.argv[1:]:
    s,k,*n=a.split(':'); d=pickle.load(open(T+f'fin/{s}~0.pkl','rb'))
    print('=====',s,d['w'],'gaps',d['gaps'][:5],'miss',list(d['miss'])[:5],'unres',str(d['unres'])[:200]); 
    if k=='u': print(d['unk']); continue
    if k=='l': print([x for x in d['log']][:14]); continue
    a,b=(map(int,n[0].split('-')) if n else (0,12))
    for sn,t,it in d['secs'][:int(k)]:
        print('##',sn,t,len(it))
        for x in it[a:b]: print('  ',('C' if x['cen'] else 'b' if x['b'] else 'p') if x['t']=='p' else 'R'+x['t'],repr(x['text'][:110]) if x['t']=='p' else ' | '.join(c[:28] for c in x['cells']).replace('\n','⏎'))
