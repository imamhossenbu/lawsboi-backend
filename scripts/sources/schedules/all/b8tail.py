def bog():
    global sub
    s='bogura-university-act-2026'; LAWS[s]=('তফসিল',[]); b=[]
    if s not in g: g.append(s)
    for l in open('bog.txt'):
        l=l.strip().replace('থাকিবে,যথা','থাকিবে, যথা')
        if l.startswith('# '): b.append(H(l[2:])); continue
        l=re.sub('(।|:|তে|যথা)-(?=$|[(ক-হঅ-ঔ])',lambda m:m[1]+('—' if m[1]!=':' else '—'),l) if re.search(r'।-|[:ে]-$',l) else l
        m=re.match(r'(\([^)]+\)|[০-৯]+।) (.*)',l)
        if not m: b.append(P(l)); continue
        b.append(P(m[2],m[1],'clause' if re.match('\\([ক-হঙ]\\)',m[1]) or (sub and re.match('\\([১-৮]\\)',m[1])) else 'para'))
        if re.match('\\([ক-ঙ]\\)',m[1]): sub=l.endswith('বোর্ড:')
        elif not(sub and re.match('\\([১-৮]\\)',m[1])) : sub=False
        if sub and l.endswith('পালন করিবেন।'): sub=False
    setlaw(LAWS,s,[('বিশ্ববিদ্যালয়ের প্রথম সংবিধি (তফসিল)',b,[])])
sub=False
js(); vat(); wild(); bog()
# ---- tail
def clean(t): return re.sub('\x02\\d*\x03','',fixt(t)).replace('প্রস্ত্তত','প্রস্তুত').replace('বস্ত্র্র','বস্ত্র').strip()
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
pickle.dump((g,LAWS),open(T+'batch8.pkl','wb')); print(len(g))
