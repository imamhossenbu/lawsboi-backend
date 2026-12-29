from rd import *
d=pymupdf.open(D+'pdf/952-0.pdf'); f=fonts_of(d)
for s in sorted(spans(d[0],f),key=lambda s:s[:2]):
    if 'ব\ue001ধ' in s[4] or 'রতা' in s[4] or s[4].startswith('সম্পূ'): print(ascii(s[4]),[round(x,1) for x in s[:4]])
for s in d[0].get_texttrace():
    y=s['chars'][0][2][1]
    if any(abs(y-q)<2 for q in (368,369,370,371,372)): print(s['type'],[(hex(c[0]),c[1],round(c[2][0],1),round(c[3][2],1)) for c in s['chars']])
