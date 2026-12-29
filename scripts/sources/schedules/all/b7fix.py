import pickle
from hand import R
f='../t261/batch7.pkl'; g,L=pickle.load(open(f,'rb'))
x=[x for x in L[g[3]][1] if x[0]=='s4'][0][2]
i=[k for k,y in enumerate(x) if y['text'].startswith('“30 Permission')]
if i: x[i[0]:i[0]+1]=R([['“30','Permission to practise as an advocate before the Supreme Court.','Eight hundred and fifty Taka,”;']],0)
j=[k for k,y in enumerate(x) if y['text']=='Taka Poisha']
if j: x[j[0]:j[0]+4]=R([['','Taka','Poisha'],['“As awarded in the decree','47','64'],['Subsequently incurred','8','12'],['Total','55','76”;']],1)
pickle.dump((g,L),open(f,'wb')); print(i,j)
