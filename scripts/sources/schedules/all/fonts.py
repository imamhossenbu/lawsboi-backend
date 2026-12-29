import fitz,sys,io
try: from fontTools.ttLib import TTFont
except Exception as e: print('no fonttools',e); TTFont=None
for i in ('952-0','1429-0','788-0','1025-0','914-0','938-0'):
    d=fitz.open(f'pdf/{i}.pdf'); seen={}
    for p in d:
        for f in p.get_fonts(full=True): seen[f[0]]=f
    print('==',i,len(d),d.metadata.get('producer'))
    for x,f in seen.items():
        n,ext,t,buf=d.extract_font(x)
        g=''
        if TTFont and buf and ext in('ttf','otf'):
            try: T=TTFont(io.BytesIO(buf)); g=(len(T.getGlyphOrder()),T.getGlyphOrder()[100:106],'GSUB' in T,'post' in T and T['post'].formatType)
            except Exception as e: g=str(e)[:50]
        print('  ',x,f[3],f[2],f[5],ext,len(buf),g)
