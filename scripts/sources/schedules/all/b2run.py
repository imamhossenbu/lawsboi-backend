from s1 import *; from todo import todo
HOLD='''bangladesh-taxation-laws medical-pr sylhet-agri bank-company upazila-parishad local-government-city unani red-crescent legal-aid nursing apbn prisoners animal-dis control-of-dis industrial-enterprises giving-effect insurance-nat carriers-act printing-pr post-office petroleum banks-nationalisation asian-re national-anthem khulna-metropolitan chittagong-metropolitan engineering-and-tech agricultural-university-ordinance chittagong-hill bogura-univ'''.split()
g=[]
for r in todo():
    if any(a.startswith(('rows','nosplit')) for a in r[2]) or any(h in r[0] for h in HOLD) or r[1]>60: continue
    prep(r[0]); g.append(r[0])
import patch; patch.patch(LAWS)
VOC={fixt(a.rsplit('|',1)[0]):int(a.rsplit('|',1)[1]) for a in open(T+'vocab.txt').read().split('\n') if '|' in a}; ok=lambda w:VOC.get(w,0)>1; ch=collections.Counter()
W=re.compile('([\u0980-\u09e3\u200c\u200d]+) ([\u0980-\u09e3\u200c\u200d]+)')
def glue(t):
    p=0
    while (m:=W.search(t,p)):
        a,c=m[1],m[2]
        if (ok(a+c) or a+c in ('রপ্তানিতব্য',)) and c not in ('ও','ঃ') and a!='আর্ট' and (not ok(a) or not ok(c) or c[0] in 'ািীুূৃেৈোৌ্ংঃঁ'): t=t[:m.start()]+a+c+t[m.end():]; ch[a+' '+c]+=1; p=m.start()
        else: p=m.start(2)
    return t
nj=0
for s in g:
    for x in LAWS[s][1]:
        bl=x[2]; i=1
        for y in bl:
            y['text']=glue(y['text'])
        while i<len(bl):
            a,c=bl[i-1],bl[i]
            if a['kind'] in('para','clause') and c['kind']=='para' and not c.get('mark') and re.match('[a-z]',c['text']) and re.search('[A-Za-z,]$',a['text']) and not a.get('notes') and not c.get('notes'): a['text']+=' '+c['text']; del bl[i]; nj+=1; print('  J',a['text'][-len(c['text'])-40:][:90])
            else: i+=1
print('joined words',list(ch.items())[:150],'lines',nj)
print(len(g),'sections',sum(len(LAWS[s][1]) for s in g),'blocks',sum(len(x[2]) for s in g for x in LAWS[s][1]))
B=re.compile('[\ufffd\ue000-\uf8ff]|[\u0980-\u09ff]- |[ািীুূৃেৈোৌ]{2}|^[ািীুূৃ্ং]')
for s in g:
    n=[y for x in LAWS[s][1] for y in x[2]]
    print(s[:44],[x[1][:60] for x in LAWS[s][1]],len(n),'heads',sum(y['kind']=='head' for y in n),'long',max(len(y['text']) for y in n),'dup',[k[:60] for k,v in collections.Counter(y['text'] for y in n if len(y['text'])>120).items() if v>1][:1])
    bad={w for w in alltext(s).split(' ') if B.search(w+' ')}
    if bad: print('    !!',[w[:40] for w in bad][:15])
pickle.dump((g,LAWS),open(T+'batch2.pkl','wb'))
