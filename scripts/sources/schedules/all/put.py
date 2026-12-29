"""put.py <batch.pkl name> rollback|commit : SQL for a batch, all or nothing, refusing acts that already have schedules"""
import sys,pickle,re,mk
T='/private/tmp/claude-501/s/844535118225/scratchpad/t261/'
g,L=pickle.load(open(T+sys.argv[1]+'.pkl','rb')); mk.LAWS=L; end=sys.argv[2]
v=','.join("'%s'"%s for s in g); o=[f"begin;\ndo $g$ begin if exists(select 1 from law_parts where part_id='schedules' and law_slug in ({v})) then raise exception 'already there'; end if; end $g$;\n"]
for s in g:
    q=mk.sql(s,'X'); assert q.count('$q$')%2==0; o.append(re.sub(r'^begin;\n','',q)[:-len('X;\n')])
n=sum(len(L[s][1]) for s in g); b=sum(len(x[2]) for s in g for x in L[s][1])
o.append(f"do $g$ declare a int; b int; begin select count(*),sum(jsonb_array_length(body)) into a,b from law_sections where n ~ '^s[0-9]+$' and law_slug in ({v}); if a<>{n} or b<>{b} then raise exception 'count % %',a,b; end if; end $g$;\nselect 'ok',count(*) from law_sections where n ~ '^s[0-9]+$' and law_slug in ({v});\n{end};\n")
open(T+f'{sys.argv[1]}.{end}.sql','w').write('\n'.join(o)); print(len(g),'acts',n,'schedules',b,'blocks')
