import json,re
R=json.load(open('/private/tmp/claude-501/s/844535118225/scratchpad/t261/fin.json'))
for r in R:
    q=[a for a in r[2] if not a.startswith('unk')]
    if not q: print(r[0][:34],r[1],'·',' ; '.join(f'{t[:80]}[{n}]' for t,n in r[3]), ('PRE…'+re.sub(r'\s+',' ',r[4])[-60:]) if r[4].strip() else '')
