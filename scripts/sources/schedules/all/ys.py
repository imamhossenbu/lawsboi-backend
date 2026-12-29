from eng import *
d=read('788-0',head='কোম্পানী আইন, ১৯৯৪',pages=(33,57,60,70,91,115,116))
for p in d:
    print(p['page'],[(round(l['y']),round(l['x0']),l['t'][:28]) for l in p['lines']][:40])
