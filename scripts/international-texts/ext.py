import sys,requests,io,re,hashlib,os,warnings,logging
warnings.filterwarnings("ignore"); logging.disable(logging.WARNING)
from pdfminer.high_level import extract_text
UA={"User-Agent":"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36","Accept-Language":"en"}
def get(u):
    p="cache/"+hashlib.md5(u.encode()).hexdigest()
    if os.path.exists(p): return open(p,"rb").read(), open(p+".ct").read()
    r=requests.get(u,headers=UA,timeout=90)
    if r.status_code!=200: raise Exception(f"HTTP {r.status_code}")
    open(p,"wb").write(r.content); ct=r.headers.get("content-type",""); open(p+".ct","w").write(ct)
    return r.content, ct
def pdftext(b): return extract_text(io.BytesIO(b))
if __name__=="__main__":
    b,ct=get(sys.argv[1])
    t=pdftext(b) if b[:4]==b"%PDF" else b.decode("utf-8","ignore")
    print(ct,len(t)); print(t[:1500])
