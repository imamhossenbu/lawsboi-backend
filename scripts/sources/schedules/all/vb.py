import pickle,sys
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
g,L=pickle.load(open(T+sys.argv[1]+'.pkl','rb'))
for a in sys.argv[2:]:
    s,k,r=a.split(':'); w=[x for x in g if x.startswith(s)][0]; x=L[w][1][int(k)-1]; i,j=map(int,r.split('-'))
    print('==',w[:40],x[1],'notes',str(x[3])[:300])
    for n,b in enumerate(x[2][i:j],i): print(n,b['kind'][0],b.get('mark') or '','|',' ¦ '.join(b['cells']) if b.get('cells') else b['text'][:170])
