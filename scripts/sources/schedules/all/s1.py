"""prepare blocks for a list of acts and write SQL"""
import sys,json,re,pickle,collections
from mk import *
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
import p2
TITLES=json.load(open('titles.json')) if __import__('os').path.exists('titles.json') else {}
YA=[('\u09af\u09bc','\u09df'),('\u09a1\u09bc','\u09dc'),('\u09a2\u09bc','\u09dd')]
def fixt(t):
    if t is None: return t
    for a,b in YA: t=t.replace(a,b)
    t=nd(t)
    t=re.sub('(?<=[।ঃ:]) ?্ত ?','— ',t); t=re.sub(' ্ত(?= |$)','—',t); t=t.replace('পস্ন','প্ল').replace('শিস্ন','শ্লি')
    t=re.sub('্তু([^্]{1,60}?)্থ',r'‘\1’',t); t=t.replace('র ্য','র‍্য'); t=re.sub('(?<![\u0980-\u09ff\u200c\u200d])র্যা','র‍্যা',t).replace('æ','“').replace('ব্র্র্যা','ব্র্যা')
    t=re.sub(r'(কর্মকা)ে-',r'\1ণ্ডে',t); t=re.sub(r'সি[ি]-কেট','সিন্ডিকেট',t); t=re.sub(r'মলকু-','মলকুণ্ড',t); t=re.sub(r'(শিক্ষকম|সম্পাদকম|সভাপতিম)-লী',r'\1ণ্ডলী',t)
    for a,b in (('সংসান্ত','সংক্রান্ত'),('র ্যা','র‍্যা'),('্তুএ্থ','‘এ’'),('ে বধ ','বৈধ '),('নিমবর্ণিত','নিম্নবর্ণিত'),('নিমেণ','নিম্নে'),('আির্র্থক','আর্থিক'),('অাঁ','আঁ'),('অা','আ'),('সত্বে্ও','সত্বেও'),('\u200b',''),('\ufeff','')): t=t.replace(a,b)
    return t
ND='দ|খ|কারাদ|অর্থদ|অগ্নিকা|কর্মকা|মানদ|চিকনদ|প্রাণদ|মৃত্যুদ|পি|কা|ভা|ম'
def nd(t):
    t=re.sub(r'(?<![\u0980-\u09ff])(কারাদ|অর্থদ|অগ্নিকা|কর্মকা|মানদ|প্রাণদ|মৃত্যুদ)([েি]?)-(?=([\u0980-\u09ff ,;।])|$)',lambda m:m[1]+'ণ্ড'+m[2],t) if '-' in t else t
    t=re.sub(r'চিকনদ-ী','চিকনদণ্ডী',t); t=re.sub(r'চিকনদি- ?','চিকনদণ্ডি ',t); t=re.sub(r'(?<![\u0980-\u09ff])দ-(?=বিধি|নীয়)','দণ্ড',t); t=re.sub(r'(?<![\u0980-\u09ff])দে-(?=র)','দণ্ডে',t)
    t=re.sub(r'(?<![\u0980-\u09ff])খ-(?=কালীন)','খণ্ড',t); t=re.sub('সিি-কেট|সি-িকেট','সিন্ডিকেট',t)
    return re.sub('(দ|খ|প|ম|কা|ভা|চ|কু|মু|গ)ন্ড(?=[^\u0980-\u09ff]|[ািীেোনপভমবকলর])',lambda m:m[0] if t[max(0,m.start()-2):m.start()].endswith(('্','্য')) else m[1]+'ণ্ড',t)
FIXES=json.load(open('fixes.json')) if __import__('os').path.exists('fixes.json') else {}
GL={'pirojpur-science-and-technology-university-act-2022':'ঙ্গ','bangladesh-university-of-professionals-act-2009':'ৎ'}
SIG=re.compile(r'^(?:(?:ড|ডঃ|মোঃ|মো|মোহাম্মদ|মুহাম্মদ|কে|এ|আ)[.।,: ].{3,40}|.{0,45}(?:সিনিয়র সচিব|সচিব|Secretary)।?)$')
def prep(slug,k=0):
    d=pickle.load(open(T+f'fin/{slug}~{k}.pkl','rb')); N=dict(d['N']); secs=[]
    for m in d['miss']: N[m]=None
    for n,t,it in d['secs']:
        it=[dict(x) for x in it]
        while it and it[-1]['t']=='p' and len(it)>5 and SIG.match(it[-1]['text'].strip()): print('  sign',slug[:30],it.pop()['text'])
        for x in it:
            if slug in GL:
                g=GL[slug]; h=lambda t:re.sub('([েি])\ufffd',lambda m:g+m[1],t).replace('\ufffd',g) if g=='ঙ্গ' else t.replace('\ufffd',g)
                if x['t']=='p': x['text']=h(x['text'])
                else: x['cells']=[h(c) for c in x['cells']]
            f=lambda q:re.sub('\x02(\\d+)\x03',lambda m:'' if N.get(m[1],0) is None else m[0],q)
            if x['t']=='p': x['text']=fixt(f(x['text']))
            else: x['cells']=[fixt(f(c)) for c in x['cells']]
        secs.append((n,re.sub(r'\b(Schedule|Form|Appendix|Part) ([a-h]|[ivx]+)(?=$|[ )])',lambda m:m[1]+' '+m[2].upper(),fixt(TITLES.get(f'{slug}:{n}') or re.sub(r'\s*[\[(]\s*(?:ধারা|অনুচ্ছেদ)[^\])]*দ্রষ্টব্য\s*[\])]','',t))),it,None))
    bn=re.search('[\u0980-\u09ff]',secs[0][1]) ; law(slug,('তপশিল' if 'তপশিল' in secs[0][1] else 'তফসিল') if bn else ('Schedules' if len(secs)>1 else 'Schedule'),secs,{k:fixt(v) for k,v in N.items() if v is not None})
    p,LL=LAWS[slug]; LAWS[slug]=(p,[(n,t,[{k:(fixt(v) if k in('text','mark') else v) for k,v in b.items()} for b in bl],nt,ex) for n,t,bl,nt,ex in LL])
def alltext(slug): return ' '.join(b['text'] for s in LAWS[slug][1] for b in s[2])
