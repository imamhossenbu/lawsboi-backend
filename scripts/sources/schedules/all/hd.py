import pickle,re,sys
for i in sys.argv[1:]:
    its,N=pickle.load(open(f'a-{i}.pkl','rb')); print('=====',i,len(its))
    for k,x in enumerate(its):
        if x['t']=='p' and re.search(r'schedule|ত[ফপ]সিল|ত[ফপ]শিল|^\W*(APPENDIX|PART|FORM)|অংশ|তপশিল|খন্ড',x['text'],re.I) and (x['cen'] or x['b'] or len(x['text'])<60): print(k,x['page'],'C' if x['cen'] else ' ','B' if x['b'] else ' ',x['text'][:160])
        elif x['t']=='h': print(k,x['page'],'H',' | '.join(x['cells'])[:200].replace('\n',' '))
