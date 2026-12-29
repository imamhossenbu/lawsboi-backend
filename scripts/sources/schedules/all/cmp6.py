import pickle,difflib,sys
a=pickle.load(open('../t261/batch6.live.pkl','rb')); b=pickle.load(open('../t261/batch6re.pkl','rb'))
n=0
def cells(y): return y.get('cells') or [y['text']]
for s in a[0]:
    X,Y=a[1][s][1],b[1][s][1]
    if len(X)!=len(Y): print('SECTIONS',s,len(X),len(Y))
    for x,y in zip(X,Y):
        A=[repr(cells(k)) for k in x[2]]; B=[repr(cells(k)) for k in y[2]]
        for op,i,j,k,l in difflib.SequenceMatcher(None,A,B,autojunk=False).get_opcodes():
            if op!='equal':
                n+=1
                if n<=40: print(s[:34],x[0],op,i,j,'\n   LIVE',' // '.join(A[i:j])[:420],'\n   NEW ',' // '.join(B[k:l])[:420])
print(n)
