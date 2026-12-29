import pickle,json,re,collections
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
L=json.load(open(T+'prof.json')); c=collections.Counter(); flag=collections.defaultdict(list)
Z=re.compile('\x02(\\d+)\x03')
for x in L:
    try: d=pickle.load(open(T+f"raw/{x['slug']}~{x['k']}.pkl",'rb'))
    except Exception: flag['fail'].append(x['slug']); continue
    t='\n'.join(i['text'] if i['t']=='p' else ' | '.join(i['cells']) for i in d['items']); s=x['slug']
    if sum(g>=3 for g in d['gaps']): flag['gap'].append((s,x['pages'],sum(d['gaps'])))
    if any(d['grid']): flag['grid'].append((s,x['pages'],sum(d['grid'])))
    m=set(Z.findall(t)); 
    if m-set(d['N']): flag['mark w/o note'].append((s,len(m-set(d['N'])),len(d['N'])))
    if set(d['N'])-m-{'?'}: flag['note w/o mark'].append((s,len(set(d['N'])-m)))
    if d['unres']: flag['unres'].append((s,d['unres'][:4]))
    b=re.findall('[\ue000-\uf8ff\ufffd\x04-\x08]',t)
    if b: flag['pua'].append((s,len(b),collections.Counter(b).most_common(3)))
    w=re.findall('[†‡ƒ„…‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ¡-ÿ]{2,}|[A-Za-z]+[ƒ†‡™š›œ¡-¿]+',t)
    if len(w)>2: flag['garble'].append((s,len(w),w[:4]))
    v=re.findall('(?<![\u0980-\u09ff])[া-ৌ্ৗ]',t)
    if v: flag['loose sign'].append((s,len(v)))
    c['chars']+=len(t); c['notes']+=len(d['N'])
print(c)
for k,v in flag.items(): print('\n##',k,len(v),v[:70])
