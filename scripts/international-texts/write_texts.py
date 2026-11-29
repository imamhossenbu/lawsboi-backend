# bodies.json → lawsboi-api/data/international/texts-2026-11/<number>.txt (what the import reads)
import json, os
d = "../../data/international/texts-2026-11/"
os.makedirs(d, exist_ok=True)
for f in os.listdir(d): os.remove(d + f)
b = json.load(open("bodies.json"))
for n, v in b.items(): open(d + f"{int(n):03d}.txt", "w").write(v["body"].strip() + "\n")
print(len(b), "texts,", sum(len(v["body"]) for v in b.values()) // 1024, "KB")
