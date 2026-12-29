import pickle
g,L=pickle.load(open('../t261/batch8.pkl','rb'))
for s in g: print(s,L[s][0],[(x[0],x[1],len(x[2]),len(x[3])) for x in L[s][1]])
s=[s for s in g if 'bogura' in s][0]
for y in L[s][1][0][2]: print(y['kind'][0],y.get('mark',''),'|',y['text'][:60],'…',y['text'][-12:])
v=[s for s in g if 'value' in s][0]
for x in L[v][1][5:7]:
    for i,y in enumerate(x[2][:8]): print(x[0],i,y['kind'],y.get('mark'),y['text'][:330])
