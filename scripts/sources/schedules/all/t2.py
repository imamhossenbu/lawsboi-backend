import sys
from build import *
H={'788-0':r'কোম্পানী আইন, ১৯৯৪','1025-0':r'মোবাইল কোর্ট আইন, ২০০৯$','367-0':r'^\d+$','957-0':r'^[০-৯]+$'}
i=sys.argv[1]
show(items(read(i,head=H.get(i)),heads=['ক্রমিক','^১ ২ ৩']),w=int(sys.argv[2]) if len(sys.argv)>2 else 170)
