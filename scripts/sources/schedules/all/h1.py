import pickle,json,re
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
SC=re.compile(r'^[\[“"(\s]*(?:the\s+)?(?:(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|1st|2nd|3rd)\s+)?(?:schedules?|appendix|annex(?:ure)?)\b.{0,25}$|^[\[“"(\s]*(?:\S+\s+)?(?:তফসিল|তপশিল|তফশিল|তফসীল|পরিশিষ্ট)\s*[-–—−:“”"\'’]*\s*[০-৯ক-হ]{0,3}[ক-হ]?[।\])”"’]*$',re.I)
L=json.load(open(T+'prof.json'))
for x in L:
    try: d=pickle.load(open(T+f"raw/{x['slug']}~{x['k']}.pkl",'rb'))
    except Exception: continue
    it=d['items']; tx=[re.sub('\x02\\d+\x03','',i['text'] if i['t']=='p' else 'T:'+' | '.join(i['cells'])) for i in it]
    h=[(k,t[:28]) for k,t in enumerate(tx) if SC.match(t.strip())]
    print(x['slug'][:52],x['pages'],len(it),h[:9],'||',' / '.join(t[:42] for t in tx[:4]))
