"""pv.py batchname slug-prefix... : prep only, save, for viewing with dump.py / checking with c5.py"""
import sys
from s1 import *
g=[]
for a in sys.argv[2:]:
    s=[r[0] for r in json.load(open(T+'fin.json')) if r[0].startswith(a)]; s=s[:1] if len(s)==1 else print("AMB",a,s) or s[-1:]
    try: prep(s[0]); g.append(s[0])
    except Exception as e: print(a,'NOSEC',e)
pickle.dump((g,LAWS),open(T+sys.argv[1]+'.pkl','wb'))
