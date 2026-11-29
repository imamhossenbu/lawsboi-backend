# Builds lawsboi-api/data/international/instruments-2026-11.json from the parsed share list (items.json).
import json, re

items = json.load(open("share/items.json"))

# Full official names where the list abbreviates (the year goes in its own field)
names = {
    1: "Optional Protocol to the International Covenant on Economic, Social and Cultural Rights",
    2: "Second Optional Protocol to the International Covenant on Civil and Political Rights, aiming at the abolition of the death penalty",
    3: "Optional Protocol to the Convention against Torture and Other Cruel, Inhuman or Degrading Treatment or Punishment",
    4: "Optional Protocol to the Convention on the Elimination of All Forms of Discrimination against Women",
    5: "Optional Protocol to the Convention on the Rights of Persons with Disabilities",
    6: "Optional Protocol to the Convention on the Rights of the Child on the sale of children, child prostitution and child pornography",
    7: "Optional Protocol to the Convention on the Rights of the Child on the involvement of children in armed conflict",
    8: "Optional Protocol to the Convention on the Rights of the Child on a communications procedure",
    9: "International Convention on the Protection of the Rights of All Migrant Workers and Members of Their Families",
    11: "Hague Convention (II) with Respect to the Laws and Customs of War on Land and its annex: Regulations concerning the Laws and Customs of War on Land",
    12: "Hague Convention (IV) respecting the Laws and Customs of War on Land and its annex: Regulations concerning the Laws and Customs of War on Land",
    13: "Hague Convention (V) respecting the Rights and Duties of Neutral Powers and Persons in Case of War on Land",
    14: "Hague Convention (XIII) concerning the Rights and Duties of Neutral Powers in Naval War",
    15: "Protocol additional to the Geneva Conventions of 12 August 1949, and relating to the Adoption of an Additional Distinctive Emblem (Protocol III)",
    16: "Convention on Prohibitions or Restrictions on the Use of Certain Conventional Weapons Which May Be Deemed to Be Excessively Injurious or to Have Indiscriminate Effects (CCW)",
    17: "Protocol on Non-Detectable Fragments (Protocol I to the CCW)",
    18: "Protocol on Prohibitions or Restrictions on the Use of Mines, Booby-Traps and Other Devices (Protocol II to the CCW, as amended on 3 May 1996)",
    19: "Protocol on Prohibitions or Restrictions on the Use of Incendiary Weapons (Protocol III to the CCW)",
    20: "Protocol on Blinding Laser Weapons (Protocol IV to the CCW)",
    21: "Protocol on Explosive Remnants of War (Protocol V to the CCW)",
    23: "Convention on the Prohibition of Military or Any Other Hostile Use of Environmental Modification Techniques (ENMOD)",
    25: "United Nations Convention against Transnational Organized Crime",
    26: "Protocol to Prevent, Suppress and Punish Trafficking in Persons, Especially Women and Children, supplementing the United Nations Convention against Transnational Organized Crime",
    27: "Protocol against the Smuggling of Migrants by Land, Sea and Air, supplementing the United Nations Convention against Transnational Organized Crime",
    28: "Protocol against the Illicit Manufacturing of and Trafficking in Firearms, Their Parts and Components and Ammunition, supplementing the United Nations Convention against Transnational Organized Crime",
    33: "United Nations Convention against Illicit Traffic in Narcotic Drugs and Psychotropic Substances",
    36: "Kyoto Protocol to the United Nations Framework Convention on Climate Change",
    39: "Cartagena Protocol on Biosafety to the Convention on Biological Diversity",
    40: "Nagoya Protocol on Access to Genetic Resources and the Fair and Equitable Sharing of Benefits Arising from their Utilization to the Convention on Biological Diversity",
    41: "Convention on International Trade in Endangered Species of Wild Fauna and Flora (CITES)",
    42: "Convention on Wetlands of International Importance especially as Waterfowl Habitat (Ramsar Convention)",
    46: "Basel Convention on the Control of Transboundary Movements of Hazardous Wastes and their Disposal",
    47: "Rotterdam Convention on the Prior Informed Consent Procedure for Certain Hazardous Chemicals and Pesticides in International Trade",
    54: "Agreement relating to the Implementation of Part XI of the United Nations Convention on the Law of the Sea of 10 December 1982",
    55: "Agreement for the Implementation of the Provisions of the United Nations Convention on the Law of the Sea of 10 December 1982 relating to the Conservation and Management of Straddling Fish Stocks and Highly Migratory Fish Stocks (UN Fish Stocks Agreement)",
    56: "International Convention for the Prevention of Pollution from Ships (MARPOL), as modified by the Protocol of 1978",
    57: "International Convention for the Safety of Life at Sea (SOLAS)",
    58: "Convention on the International Regulations for Preventing Collisions at Sea (COLREG)",
    65: "Marrakesh Agreement Establishing the World Trade Organization",
    66: "General Agreement on Tariffs and Trade 1994 (GATT 1994)",
    67: "General Agreement on Trade in Services (GATS)",
    68: "Agreement on Trade-Related Aspects of Intellectual Property Rights (TRIPS Agreement)",
    69: "Agreement on the Application of Sanitary and Phytosanitary Measures (SPS Agreement)",
    70: "Agreement on Technical Barriers to Trade (TBT Agreement)",
    73: "UNCITRAL Model Law on International Commercial Arbitration (with amendments as adopted in 2006)",
    83: "Treaty on Principles Governing the Activities of States in the Exploration and Use of Outer Space, including the Moon and Other Celestial Bodies (Outer Space Treaty)",
    89: "Convention for the Unification of Certain Rules for International Carriage by Air (Montreal Convention, 1999)",
    90: "Convention for the Suppression of Unlawful Seizure of Aircraft (Hague Convention, 1970)",
    91: "Convention for the Suppression of Unlawful Acts against the Safety of Civil Aviation (Montreal Convention, 1971)",
    92: "Protocol for the Suppression of Unlawful Acts of Violence at Airports Serving International Civil Aviation, supplementary to the Montreal Convention of 1971",
    93: "Convention on the Suppression of Unlawful Acts Relating to International Civil Aviation (Beijing Convention)",
    103: "Constitution of the International Labour Organization",
    119: "Supplementary Convention on the Abolition of Slavery, the Slave Trade, and Institutions and Practices Similar to Slavery",
}
years = {56: 1973, 18: 1980, 73: 1985}

def category(n):
    if 1 <= n <= 10: return "human-rights"
    if 11 <= n <= 21: return "ihl"
    if n in (22, 23): return "disarmament"
    if n == 24: return "criminal"
    if 25 <= n <= 33: return "transnational-crime"
    if n == 34: return "human-rights"
    if 35 <= n <= 49: return "environment"
    if 50 <= n <= 59: return "sea"
    if 60 <= n <= 64: return "diplomatic"
    if n == 68: return "intellectual-property"
    if 65 <= n <= 74: return "trade"
    if 75 <= n <= 82: return "refugee"
    if 83 <= n <= 87: return "space"
    if 88 <= n <= 93: return "aviation"
    if 94 <= n <= 102: return "intellectual-property"
    if 103 <= n <= 113: return "labour"
    if n in (114, 115): return "diplomatic"
    if n in (118, 119, 120): return "human-rights"
    return "other"  # 116, 121–123

# The list names some instruments twice: one row each, the later number noted
merged = {117: 24, 98: 68}
notes = {
    24: "Listed twice in the source list (no. 24 and no. 117); kept once.",
    68: "Listed twice in the source list (no. 68 under trade and no. 98 under intellectual property); kept once. Part of the WTO agreements.",
    18: "The text shown is Protocol II as amended on 3 May 1996.",
    73: "Not a treaty: a model law that States may adopt into their own legislation (non-binding).",
    80: "Not a treaty: a regional declaration adopted by experts and governments of Latin America (non-binding).",
    81: "Not a treaty: endorsed by the UN General Assembly (resolution 73/195); legally non-binding.",
    82: "Not a treaty: affirmed by the UN General Assembly (resolution 73/151); legally non-binding.",
    56: "MARPOL 73/78: the 1973 Convention as modified by the 1978 Protocol.",
}

def year_of(n, raw):
    if n in years: return years[n]
    m = re.findall(r"\b(1[89]\d\d|20\d\d)\b", raw)
    return int(m[0]) if m else None

def clean_name(n, raw):
    if n in names: return names[n]
    # "Paris Agreement (2015)" → "Paris Agreement"; "Forced Labour Convention, 1930 (No. 29)" stays
    return re.sub(r"\s*\((1[89]\d\d|20\d\d)\)\s*$", "", raw).strip()

out = []
for it in items:
    n = it["number"]
    if n in merged: continue
    out.append({
        "number": n,
        "section": it["section"],
        "sectionTitle": it["sectionTitle"],
        "listed": it["raw"],
        "name": clean_name(n, it["raw"]),
        "year": year_of(n, it["raw"]),
        "category": category(n),
        "sourceLabel": it["label"],
        "sourceUrl": it["url"],
        "notes": notes.get(n, ""),
        "alsoListedAs": [k for k, v in merged.items() if v == n],
    })
json.dump({"source": "ChatGPT shared audit of the Lawsboi international law section (Nov 2026)", "listed": len(items), "rows": len(out),
           "merged": [{"number": k, "into": v} for k, v in merged.items()], "instruments": out},
          open("../../data/international/instruments-2026-11.json", "w"), indent=1, ensure_ascii=False)
print(len(items), len(out))
