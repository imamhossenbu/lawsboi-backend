import re
Z=re.compile('\x02\\d+\x03')
M=lambda n:f'\x02{n}\x03'
def fix(o):
    R=[x for x in o if x['t']=='r']
    pl=lambda t:re.sub(r'[\[\]]','',Z.sub('',t)).replace('\n',' ').strip()
    def f(pg,sec=None,off=''):
        c=[x for x in o if x['t']=='r' and x['page']==pg and (sec is None or pl(x['cells'][0]).startswith(sec)) and pl(x['cells'][1] if len(x['cells'])>1 else '').startswith(off)]
        assert c,(pg,sec,off,[x['cells'][:2] for x in o if x['t']=='r' and x['page']==pg])
        return c[0]
    def h(pg,t):
        c=[x for x in o if x['t']=='p' and x['page']==pg and pl(x['text']).startswith(t)]; assert c,(pg,t); return c[0]
    bl=lambda x:not any(pl(c).strip(' .*') for c in x['cells']) and '***' not in ''.join(x['cells'])
    o[:]=[x for x in o if not(x['t']=='r' and bl(x))]
    # p5: s.120 has two rows
    x=f(5,'120'); x['cells'][1]='Concealing a design to commit an offence punishable with imprisonment if the offence be committed.'; x['cells'][6]='Ditto'
    n=[y for y in o if y['t']=='r' and y['page']==5]; y=n[-1]; assert y['cells'][6].startswith('Imprisonment extending to one-eighth'),y; y['cells'][1]='If the offence be not committed.'; y['cells'][6]='Imprisonment extending to one-eighth part of the longest term, and of the description, provided for the offence, or fine, or both.'
    o.remove(h(5,'both.'))
    z=n[n.index(x)-1]; assert z['cells'][1].startswith('If the offence be not committed'),z; z['cells'][6]='Imprisonment extending to a quarter part of the longest term, and of any description, provided for the offence, or fine, or both.'
    # p6
    x=f(6,'120B'); y=f(6,'','Any other'); x['cells'][2]=re.sub(r'\s*Shall not.*$','',x['cells'][2],flags=re.S); y['cells'][2]='Shall not arrest without a warrant.'
    x['cells'][7]=M(1)+'[Court by which abetment of the offence which is the object of conspiracy is triable.]'; y['cells'][7]=M(2)+'[Any Judicial Magistrate]'
    h(6,'CHAPTER VI.')['text']='CHAPTER VI.—OFFENCES AGAINST THE STATE'; f(6,'121')['cells'][7]='Court of Session.'
    # p13
    x=f(13,'147'); x['cells'][3]='Warrant'; x['cells'][6]='Imprisonment of either description for 2 years, or fine or both.'
    f(13,'148')['cells'][6]='Imprisonment of either description for 3 years, or fine, or both.'
    f(13,'149')['cells'][6]='The same as for the offence.'; f(13,'150')['cells'][6]='The same as for a member of such assembly, and for any offence committed by any member of such assembly.'
    # p20
    P=[y for y in o if y['t']=='r' and y['page']==20]; i=o.index(P[0]); o[:]=[y for y in o if y not in P]
    D='Ditto'; J=M(1)+'[Any Judicial Magistrate].'
    new=[['172.','Absconding to avoid service of summons or other proceeding from a public servant.','Shall not arrest without warrant.','Summons','Bailable','Not compoundable','Simple imprisonment for 1 month, or fine of 500 Taka, or both.',J],
    ['','If summons or notice require attendance in person, etc., in a Court of Justice.',D,D,D,D,'Simple imprisonment for 6 months, or fine of 1,000 Taka, or both.','Ditto.'],
    ['173.','Preventing the service, or the affixing of any summons or notice, or the removal of it when it has been affixed or preventing a proclamation.',D,D,D,D,'Simple imprisonment for 1 month, or fine of 500 Taka, or both.',J],
    ['','If summons, etc., require attendance in person, etc., in a Court of Justice.',D,D,D,D,'Simple imprisonment for 6 months, or fine of 1,000 Taka, or both.','Ditto'],
    ['174.','No obeying a legal order to attend at a certain place in person or by agent, or departing therefrom without authority.',D,D,D,D,'Simple imprisonment for 1 month, or fine of 500 Taka, or both.',J]]
    k=max(j for j,y in enumerate(o) if y['page']<20)+1
    while o[k]['t']=='p' and o[k]['page']==20: k+=1
    o[k:k]=[dict(t='r',cells=c,page=20) for c in new]
    # p26 heading over two lines
    x=h(26,'CHAPTER XI.'); y=h(26,'PUBLIC JUSTICE'); x['text']+=' PUBLIC JUSTICE'; o.remove(y)
    # p40
    x=f(40,'','If the person'); x['cells'][6]='Ditto'; a=o[o.index(x)-1]
    if not a['cells'][6].rstrip('.').endswith('fine'): a['cells'][6]=a['cells'][6].rstrip()+' and fine.'
    x=f(40,'225A'); 
    if pl(x['cells'][7]): b=o[o.index(x)-1]; b['cells'][7]=b['cells'][7].rstrip()+' '+x['cells'][7]; x['cells'][7]=''
    x=f(41,'','Resistance'); x['cells'][0]='225B.'
    for y in [y for y in o if y['page']==41 and y['t']=='r' and '***' in ''.join(y['cells'])]: y['cells']=[M(3)+'[***]']+['']*7
    x=f(51,'264'); x['cells'][2]='Shall not arrest without warrant.'; x['cells'][6]='Imprisonment of either description for 1 year, or fine, or both.'
    f(55,'284')['cells'][2]='Shall not arrest without warrant.'; f(55,'285')['cells'][2]='May arrest without warrant.'
    # p60
    x=f(60,'302'); x['cells'][0]='302.'; h(60,'CHAPTER XVI')['text']='CHAPTER XVI.- OFFENCE AFFECTING THE HUMAN BODY- Of Offences Affecting Life'
    f(60,'','Murder by')['cells'][0]='303.'; f(60,'','Culpable')['cells'][0]='304.'; f(60,'','Causing death by rash')['cells'][0]='304A.'
    o[:]=[y for y in o if not(y['t']=='r' and y['page']==60 and not any(pl(c) for c in y['cells'][1:]))]
    # p64
    P=[y for y in o if y['page']==64 and y['t']=='r' and 'Of the Causing' in ' '.join(y['cells'])]; k=o.index(P[0]); o[k]=dict(t='p',text='Of the Causing of Miscarriage; of Injuries to Unborn children; of the Exposure of Infants; and of the Concealment of births',b=True,cen=True,page=64,x=0,size=8)
    x=f(64,'','Causing misc'); x['cells'][0]='312.'; x['cells'][7]=M(4)+'[Metropolitan Magistrate or Magistrate of the first or second class.]'
    o[:]=[y for y in o if not(y['t']=='r' and y['page']==64 and not any(pl(c) for c in y['cells'][1:7]))]
    # p91
    P=[y for y in o if y['t']=='r' and y['page']==91 and 'Of the Receiving' in ' '.join(y['cells'])]; k=o.index(P[0]); o[k]=dict(t='p',text='Of the Receiving of Stolen Property',b=True,cen=True,page=91,x=0,size=8)
    # p80
    x=f(80,'376'); k=o.index(x)
    if 'Of' in x['cells'][3]: o[k:k]=[dict(t='p',text='Of Rape',b=True,cen=True,page=80,x=0,size=8)]; y=o[k+2]; y['cells'][0]=x['cells'][0]; y['cells'][1]=re.sub(r'^Rape\.\s*','',y['cells'][1]); y['cells'][1]='Rape.\n'+y['cells'][1]; o.remove(x)
    # p75
    x=f(75,'358'); x['cells'][1]=re.sub(r'\s*Of Kidnapping.*','',x['cells'][1],flags=re.S); x['cells'][5]='Compoundable'; x['cells'][6]='Simple imprisonment for 1 month, or fine of 200 Taka, or both.'
    o[o.index(x)+1:o.index(x)+1]=[dict(t='p',text='Of Kidnapping, Abduction, Slavery and Forced Labour.',b=True,cen=True,page=75,x=0,size=8)]
    # p102
    for s in ('456','457'): x=f(102,s); x['cells'][0]=s+'.'; x['cells'][1]='Lurking house-'+x['cells'][1].lstrip()
    # p113
    J2=M(2)+'[Any Judicial Magistrate].'
    P=[y for y in o if y['page']==113 and y['t']=='r' and '***' in ' '.join(y['cells'])]; k=o.index(P[0])
    st=lambda:dict(t='r',cells=[M(1)+'[***','***','***','***','***','***','***','***]'],page=113)
    o[k:k+1]=[st(),dict(t='r',cells=['491.','Being bound to attend on or supply the wants of a person who is helpless from youth, unsoundness of mind or disease, and voluntarily omitting to do so.','Shall not arrest without warrant.','Summons','Bailable','Compoundable.','Imprisonment of either description for 3 months, or fine of 200 Taka, or both.',J2],page=113)]
    y=o.index(P[1]); o[y]=st()
    o[:]=[y for y in o if not(y['page']==115 and y['t']=='r' and [pl(c) for c in y['cells']]==list('12345678'))]
    h(115,'CHAPTER XXI.')['text']='CHAPTER XXI.- DEFAMATION'; h(115,'CHAPTER XXII')['text']='CHAPTER XXII.—CRIMINAL INTIMIDATION, INSULT '+M(3)+'[PREJUDICIAL ACT AND ANNOYANCE]'; h(117,'CHAPTER XXIII')['text']='CHAPTER XXIII.− ATTEMPTS TO COMMIT OFFENCES'
    f(105,'','When the valu')['cells'][1:3]=['When the valuable security is a promissory note of the Government.','May arrest without warrant.']
    # an end that slid into the next row
    Rr=[x for x in o if x['t']=='r' and len(x['cells'])==8]
    for a,b in zip(Rr,Rr[1:]):
        for k in (1,2,3,6,7):
            m=re.match(r'^((?:custody|coin|that behalf|in that behalf|behalf|altered|public authority|or both|Rape|class|instance)\.\]?)\s*(.*)$',b['cells'][k].strip(),re.S)
            if m and not(k==1 and m[1]=='Rape.' ):
                t=pl(a['cells'][k])
                if m[1]=='instance.': pass
                elif not t.endswith(m[1].rstrip(']')): a['cells'][k]=a['cells'][k].rstrip().rstrip(',')+(', ' if m[1]=='or both.' and not t.endswith('fine') and not t.endswith(',') else ' ')+m[1]
                b['cells'][k]=m[2]
        a['cells']=[re.sub(r'Imrpsion-ment|Imrprison-ment|Imprison-ment','Imprisonment',re.sub(r' -(?=litan|tan)','',c)) for c in a['cells']]
    o[:]=[y for y in o if not(y['t']=='r' and bl(y))]
    for y in o:
        if y['t']=='r': y['cells']=[re.sub(r'\bcompoun- dable','compoundable',re.sub(r'\bwa rrant','warrant',c)).strip() for c in y['cells']]
    return o
