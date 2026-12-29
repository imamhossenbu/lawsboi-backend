from todo import *; import re,sys
Z=re.compile('\x02(\\d+)\x03')
for r in todo():
    f=[a for a in r[2] if a.startswith(('gaps','nomark','pre-sched','unres'))]
    if not f or r[1]>60 and 'x' not in sys.argv: continue
    d=pickle.load(open(T+f'fin/{r[0]}~0.pkl','rb')); print('==',r[0][:46],r[2])
    if any(a.startswith('gaps') for a in f):
        print('  GAPS',d['gaps'][:12])
        for s,_,it in d['secs']:
            last=None
            for k,x in enumerate(it):
                if x['t']!='p': continue
                m=re.match(r'^[\[“\s\x02\d\x03]*?([০-৯]{1,3})।|^[\[\s]*(\d{1,3})\.(?!\d)',x['text'])
                if m:
                    n=int((m[1] or m[2]).translate(str.maketrans('০১২৩৪৫৬৭৮৯','0123456789')))
                    if (last,n) in d['gaps'][:3]: print('    ',(last,n),repr(it[k-1].get('text','ROW')[:60]),'→',repr(x['text'][:70]))
                    last=n
    if any(a.startswith('nomark') for a in f):
        t='\n'.join(x['text'] if x['t']=='p' else ' '.join(x['cells']) for s in d['secs'] for x in s[2]); print('  MARKS',[re.sub('\x02(\\d+)\x03',r'«\1»',t[max(0,m.start()-12):m.end()+18]).replace('\n','⏎') for m in Z.finditer(t) if m[1] in d['miss']][:5],'N',list(d['N'].items())[:2],'UN',str(d['unres'])[:160])
    if 'pre-sched' in f: print('  PRE',repr(re.sub(r'\s+',' ',d['pre'])[-230:]),'→',[ (x.get('text') or str(x.get('cells')))[:50] for x in d['secs'][0][2][:3]] if d['secs'] else '')
