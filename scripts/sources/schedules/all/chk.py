import re,json,collections,unicodedata,sys
c=json.load(open('corp.json'))
for i in sys.argv[1:]:
    t=unicodedata.normalize('NFC',open(f'q-{i}.txt').read()); w=collections.Counter(re.findall('[\u0980-\u09e5]+',t))
    bad=[(x,n) for x,n in w.most_common() if c.get(x,0)<2 and len(x)>1]
    glued=[x for x,n in bad if any(c.get(x[:k],0)>20 and c.get(x[k:],0)>20 and len(x)-k>2 and k>3 for k in range(4,len(x)-2)) and re.search('র্',x)]
    print('==',i,sum(w.values()),len(bad),'glued?',glued)
