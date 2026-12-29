# ---- tail
def clean(t): return re.sub('\x02\\d*\x03','',glue(fixt(t))).replace('প্রস্ত্তত','প্রস্তুত').replace('বস্ত্র্র','বস্ত্র').strip()
bad=[]
for s_ in g:
    LAWS[s_]=(LAWS[s_][0],[list(x) for x in LAWS[s_][1]])
    for x in LAWS[s_][1]:
        used={n for y in x[2] for n in y.get('notes',[]) or []}
        if len(used)!=len(x[3] or []): bad.append((s_,x[0],sorted(used),x[3]))
        for y in x[2]:
            y['text']=clean(y['text'])
            if y.get('cells'): y['cells']=['\n'.join(clean(q) for q in c.split('\n')) for c in y['cells']]; y['text']=' | '.join(c.replace('\n',' ') for c in y['cells'] if c)
print('NOTES',*bad,sep='\n')
pickle.dump((g,LAWS),open(T+'batch6.pkl','wb')); print(len(g))
