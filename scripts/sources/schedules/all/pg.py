import sys
t=open(sys.argv[1]).read(); k=t.index(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2] else 0; w=int(sys.argv[3]) if len(sys.argv)>3 else 220
b=0
for l in t[k:].split('\n'):
    l=l[:w]; b+=len(l.encode())+1
    if b>28500: print('>>>',l[:60]); break
    print(l)
