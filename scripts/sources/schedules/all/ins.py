import sys,importlib,re
from mk import LAWS,sql
importlib.import_module(sys.argv[1]); end=sys.argv[2]
for s in (sys.argv[3:] or list(LAWS)):
    open(f"sql-{s}.sql","w").write(sql(s,end)); print(s,len(LAWS[s][1]),sum(len(x[2]) for x in LAWS[s][1]))
