import json,pickle,os
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
done=set()
for b in os.listdir(T):
    if b.startswith('batch') and b.endswith('.pkl') and os.path.exists(T+b[:-4]+'.done'): done|=set(pickle.load(open(T+b,'rb'))[0])
SKIP={'agricultural-debtors-act-1935','bangladesh-industrial-development-corporation-dissolution-order-1972','kazis-act-1880'}
def todo(): return [r for r in json.load(open(T+'fin.json')) if r[0] not in done|SKIP]
if __name__=='__main__':
    t=todo(); print(len(t)); [print(r[0][:52],r[1],r[2],len(r[3])) for r in t]
