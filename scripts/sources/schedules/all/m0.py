import pickle,json,re
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
L=json.load(open(T+'prof.json')); st=set('the act ordinance order of and bangladesh law আইন অধ্যাদেশ বাংলাদেশ regulation'.split())
w=lambda t:{q for q in re.findall('[a-z]{3,}|[\u0980-\u09ff]{3,}',t.lower()) if q not in st}
print('HEAD MISMATCH')
for x in L:
    d=pickle.load(open(T+f"fin/{x['slug']}~{x['k']}.pkl",'rb')); h=[q[2] for q in d['log'] if q[0]=='head' and w(q[2])]
    if h and not (w(' '.join(h[:3]))&(w(x['en'])|w(x['bn'])|w(x['slug'].replace('-',' ')))) and 'গেজেট' not in h[0]: print(x['slug'],h[:2])
print('OUTLINE')
R=json.load(open(T+'fin.json'))
for r in R:
    q=[a for a in r[2] if not a.startswith('unk')]
    if q or re.search('university|council-act-1989',r[0]) or r[1]>9: continue
    d=pickle.load(open(T+f'fin/{r[0]}~0.pkl','rb')); print('=='+r[0][:40])
    for s in d['secs']:
        o=[('C' if y['cen'] else 'b' if y['b'] else '')+re.sub('\x02\\d+\x03','°',y['text'])[:62]+(f"…{len(y['text'])}" if len(y['text'])>62 else '') for y in s[2] if y['t']=='p']
        print(s[0],'¦'.join(o[:11]),'' if len(o)<12 else '…'+'¦'.join(o[-2:]))
