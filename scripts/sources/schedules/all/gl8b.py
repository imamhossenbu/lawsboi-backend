exec(open('gl8.py').read().split('g,L=')[0])
g,L=pickle.load(open(T+'batch8.pkl','rb'))
for s in g:
    for x in L[s][1]:
        for y in x[2]:
            f=lambda c: c if 'আলট্রা ভায়োলেট'[:6] in c else glue(c)
            if y.get('cells'):
                n=[f(c) for c in y['cells']]
                if n!=y['cells']: print(n); y['cells']=n; y['text']=' | '.join(c.replace('\n',' ') for c in n if c)
            elif f(y['text'])!=y['text']:
                a=y['text']; y['text']=f(a); i=next(i for i,(p,q) in enumerate(zip(a,y['text'])) if p!=q); print(a[i-15:i+15],'->',y['text'][i-15:i+15])
pickle.dump((g,L),open(T+'batch8.pkl','wb'))
