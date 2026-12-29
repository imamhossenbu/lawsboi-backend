import pickle,json,sys
T='../t261/'; a=pickle.load(open(T+'batch4.live.pkl','rb'))[1]; b=pickle.load(open(T+'batch4n.pkl','rb'))[1]; end=sys.argv[1]
o=['begin;']; q=lambda t:'null' if t is None else '$q$'+t+'$q$'; J=lambda v:q(json.dumps(v,ensure_ascii=False))+'::jsonb'; n=0
for s in b:
    A={x[0]:x for x in a[s][1]}
    for x in b[s][1]:
        if x[0] in A:
            if list(A[x[0]][:4])==list(x[:4]): continue
            assert len(json.dumps(x[2]))>.9*len(json.dumps(A[x[0]][2]))or 'epz' in s,(s,x[0])
            o.append(f"update law_sections set title={q(x[1])},body={J(x[2])},notes={J(x[3])} where law_slug='{s}' and n='{x[0]}';"); n+=1
        else:
            o.append(f"insert into law_sections(law_slug,part_id,n,title,body,notes,explanation,sort_order) select '{s}',part_id,{q(x[0])},{q(x[1])},{J(x[2])},{J(x[3])},null,(select max(sort_order)+1 from law_sections where law_slug='{s}') from law_sections where law_slug='{s}' and n='s1';"); n+=1
        print(end,s,x[0],x[0] in A)
    if [x[0] for x in a[s][1] if x[0] not in {y[0] for y in b[s][1]}]: raise SystemExit('gone '+s)
o.append(f"select law_slug,n,jsonb_array_length(body),sort_order from law_sections where law_slug in ('bangladesh-epz-labour-act-2019','chittagong-hill-tracts-laws-regulation-1952') and n~'^s[0-9]' order by 1,sort_order;\n{end};")
open(T+f'fix4.{end}.sql','w').write('\n'.join(o))
