import pickle,sys
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
b,w,n=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); g,L=pickle.load(open(T+b+'.pkl','rb')); a=int(sys.argv[4]); z=int(sys.argv[5])
for s in g[a:z]:
    print('=='+s[:46])
    for x in L[s][1]:
        B=x[2]; print(' #',x[0],x[1][:60],len(B),'N',len(x[3] or []))
        for i,y in enumerate(B):
            if n<=i<len(B)-3: continue
            print(i,y['kind'][0]+('H' if y.get('head') else ''),y.get('mark') or '',' ¦ '.join(c.replace('\n','⏎')[:w] for c in y['cells']) if y.get('cells') else y['text'][:w*2])
