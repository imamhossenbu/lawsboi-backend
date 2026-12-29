import pickle,sys
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
b,w=sys.argv[1],int(sys.argv[2]); g,L=pickle.load(open(T+b+'.pkl','rb'))
for s in g:
    if len(sys.argv)>3 and not any(s.startswith(a) for a in sys.argv[3:]): continue
    print('=='+s)
    for x in L[s][1]:
        print(' ##',x[0],x[1],'| notes',len(x[3] or []))
        for i,y in enumerate(x[2]): print(i,y['kind'][0]+('H' if y.get('head') else ''),y.get('mark') or '',' ¦ '.join(c.replace('\n','⏎')[:w] for c in y['cells']) if y.get('cells') else y['text'][:w*3],('N%s'%y['notes']) if y.get('notes') else '')
