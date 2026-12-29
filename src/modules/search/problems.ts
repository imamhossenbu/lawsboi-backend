import type { TopicTarget } from "../catalogue/aliases.js";
import { latinDigits, type Text } from "../catalogue/shared.js";

// Everyday problems, as people write them ("vara dey na ki korbo", "জমি দখল করে নিয়েছে", "my boss fired me"), and what
// each is called in law. Matching one costs nothing and answers at once; only what isn't here goes to the model.

export interface Problem {
  id: string;
  /** What the problem is called, for "we understood this as". */
  label: Text;
  /** Every group must be present: at least one of its stems begins a word of the query (a stem with a space is
   * looked for as a phrase, one of three letters or fewer must be the whole word). */
  all: string[][];
  /** Any of these stems means it is about something else. */
  not?: string[];
  /** The provisions a lawyer would open first. */
  provisions: TopicTarget[];
  /** Words to search the judgments for, in the judgments' own English. */
  terms: { label: Text; q: string }[];
  /** The document to start from (drafts/templates.ts). */
  draft?: string;
}

const MFLO = "muslim-family-laws-ordinance-1961";
const PC = "penal-code-1860";
const CRPC = "crpc-1898";
const SRA = "specific-relief-act-1877";
const LABOUR = "labour-act-2006";
const WOMEN = "women-and-children-repression-prevention-act-2000";
const CYBER = "cyber-protection-act-2026";
const LANDCRIME = "land-crimes-prevention-and-remedy-act-2023";
const RENT = "premises-rent-control-act-1991";
const TPA = "transfer-of-property-act-1882";
const CONSUMER = "consumer-rights-protection-act-2009";
const FAMILY = "family-courts-act-2023";
const OVERSEAS = "overseas-employment-and-migrants-act-2013";
const DV = "domestic-violence-prevention-and-protection-act-2010";

const at = (slug: string, ...ns: string[]): TopicTarget[] => ns.map((n) => ({ slug, n }));
const term = (q: string, en: string, bn: string) => ({ q, label: { en, bn } });

// Words shared by several problems
const RENTING = ["ভাড়া", "ভারাটিয়া", "বাড়িওয়ালা", "বাড়িওয়ালা", "বাড়ীওয়ালা", "vara", "varatia", "bhara", "bharatia", "bariwala", "bariola", "barioala", "tenant", "landlord", "rent", "rented"];
const LAND = ["জমি", "জায়গা", "ভূমি", "ভিটা", "jomi", "jomin", "jayga", "jaiga", "jaega", "vumi", "bhumi", "land", "plot", "property", "সম্পত্তি", "sompotti", "shompotti"];
const HUSBAND = ["স্বামী", "স্বামি", "জামাই", "shami", "sami", "swami", "husband", "jamai"];
const WIFE = ["স্ত্রী", "স্ত্রি", "বউ", "stri", "bou", "wife"];
const JOB = ["চাকরি", "চাকুরি", "চাকরী", "চাকুরী", "chakri", "cakri", "chakuri", "job", "boss", "employer", "company", "office", "অফিস", "কোম্পানি", "মালিক", "malik", "factory", "ফ্যাক্টরি", "গার্মেন্টস", "garments"];
const POLICE = ["পুলিশ", "police", "polish", "pulish"];

// More particular problems come first: the first that matches is the answer
export const PROBLEMS: Problem[] = [
  {
    id: "eviction",
    draft: "tenant-quit-notice",
    label: { en: "Evicting a tenant and the notice to quit", bn: "ভাড়াটিয়া উচ্ছেদ ও বাড়ি ছাড়ার নোটিশ" },
    all: [RENTING, ["উঠি", "উচ্ছেদ", "নামি", "বের", "ছাড়", "নোটিশ", "তাড়ি", "uthi", "uthay", "ucched", "uched", "nami", "ber", "char", "notice", "notis", "evict", "throw", "kick", "leave", "vacate"]],
    provisions: [...at(TPA, "106", "111"), ...at(RENT, "18")],
    terms: [term("tenant eviction", "Eviction of a tenant", "ভাড়াটিয়া উচ্ছেদ"), term("monthly tenant", "Monthly tenancy", "মাসিক ভাড়াটিয়া"), term("ejectment tenant", "Ejectment suit", "উচ্ছেদের মামলা")],
  },
  {
    id: "rent-unpaid",
    draft: "tenant-quit-notice",
    label: { en: "Unpaid rent", bn: "ভাড়া বকেয়া" },
    all: [RENTING, ["দেয়", "দিচ্ছে", "দিতেছে", "দিচ্ছেন", "বকেয়া", "বাকি", "dey", "dei", "dicche", "diche", "ditese", "bokeya", "baki", "pay", "paying", "paid", "unpaid", "arrear", "default"]],
    not: ["নেয়", "নিচ্ছে", "ney", "nicche", "refus"],
    provisions: [...at(TPA, "108", "106"), ...at(RENT, "18", "13")],
    terms: [term("defaulter rent tenant", "Tenant in default", "ভাড়া খেলাপি"), term("arrear rent", "Arrears of rent", "বকেয়া ভাড়া"), term("tenant eviction", "Eviction of a tenant", "ভাড়াটিয়া উচ্ছেদ")],
  },
  {
    id: "rent-raised",
    draft: "rent-agreement",
    label: { en: "Rent increase, advance and receipts", bn: "ভাড়া বাড়ানো, অগ্রিম ও রসিদ" },
    all: [RENTING, ["বাড়া", "বাড়াচ্ছে", "বেশি", "অগ্রিম", "রশিদ", "রসিদ", "barai", "baray", "bariye", "barie", "barat", "besi", "beshi", "advance", "increas", "raise", "receipt", "rosid", "deposit", "নেয়", "নিচ্ছে", "ney", "refus"]],
    provisions: at(RENT, "10", "13", "16", "19"),
    terms: [term("rent control", "Rent control", "বাড়ি ভাড়া নিয়ন্ত্রণ"), term("deposit rent controller", "Depositing rent with the Controller", "নিয়ন্ত্রকের কাছে ভাড়া জমা")],
  },
  {
    id: "land-grabbed",
    label: { en: "Dispossession from land and getting it back", bn: "জমি থেকে বেদখল ও দখল ফেরত" },
    all: [LAND, ["দখল", "বেদখল", "কেড়ে", "dokhol", "dokol", "dokhal", "bedokhol", "grab", "occup", "encroach", "possess", "dispossess", "taken"]],
    provisions: [...at(LANDCRIME, "7", "8"), ...at(SRA, "9", "8"), ...at(CRPC, "145")],
    terms: [term("dispossession recovery possession", "Recovery of possession", "দখল পুনরুদ্ধার"), term("section 9 specific relief", "Summary suit for possession", "দখল পুনরুদ্ধারের সংক্ষিপ্ত মামলা"), term("khas possession", "Khas possession", "খাস দখল")],
  },
  {
    id: "forged-deed",
    label: { en: "Forged deed or land fraud", bn: "জাল দলিল ও জমি নিয়ে প্রতারণা" },
    all: [["দলিল", "dolil", "deed", "jomi", "জমি", "land"], ["জাল", "ভুয়া", "নকল", "jal", "vua", "bhua", "vuya", "fake", "forg", "fraud", "প্রতারণা", "protarona"]],
    provisions: [...at(LANDCRIME, "4", "5"), ...at(SRA, "39"), ...at(PC, "467", "471")],
    terms: [term("forged deed", "Forged deed", "জাল দলিল"), term("cancellation deed", "Cancellation of a deed", "দলিল বাতিল"), term("fraudulent deed", "Deed got by fraud", "প্রতারণার দলিল")],
  },
  {
    id: "land-share",
    label: { en: "Share of inherited property and partition", bn: "ওয়ারিশি সম্পত্তির ভাগ ও বাটোয়ারা" },
    all: [[...LAND, "ওয়ারিশ", "উত্তরাধিকার", "পৈতৃক", "warish", "warisi", "oarish", "inherit"], ["ভাগ", "অংশ", "হিস্যা", "বাটোয়ারা", "বণ্টন", "বন্টন", "ওয়ারিশ", "vag", "bhag", "ongsho", "hissa", "batoara", "bantan", "share", "partition", "inherit", "warish"]],
    provisions: [...at(MFLO, "4"), ...at("partition-act-1893", "4"), ...at("state-acquisition-and-tenancy-act-1950", "143B")],
    terms: [term("partition suit", "Partition suit", "বাটোয়ারা মামলা"), term("co-sharer", "Co-sharers", "সহ-শরিক"), term("inheritance heirs", "Inheritance", "উত্তরাধিকার")],
  },
  {
    id: "land-record",
    label: { en: "Mutation and wrong land records", bn: "নামজারি ও খতিয়ানের ভুল" },
    all: [["নামজারি", "খারিজ", "খতিয়ান", "রেকর্ড", "namjari", "kharij", "khotian", "khatian", "khotiyan", "mutation"], ["জমি", "ভুল", "সংশোধন", "কর", "হয়", "নামজারি", "খতিয়ান", "jomi", "vul", "bhul", "songshodhon", "kor", "hoy", "namjari", "khotian", "khatian", "mutation", "land", "wrong", "correct"]],
    not: ["মামলা", "mamla", "আরজি", "arji"],
    provisions: at("state-acquisition-and-tenancy-act-1950", "143", "143B", "145A", "150"),
    terms: [term("mutation khatian", "Mutation", "নামজারি"), term("record of rights correction", "Correcting the record of rights", "খতিয়ান সংশোধন"), term("land survey tribunal", "Land Survey Tribunal", "ল্যান্ড সার্ভে ট্রাইব্যুনাল")],
  },
  {
    id: "dower",
    label: { en: "Recovering dower (denmohor)", bn: "দেনমোহর আদায়" },
    all: [["দেনমোহর", "মোহরানা", "মোহর", "কাবিন", "denmohor", "denmohar", "denmahar", "mohorana", "mohor", "kabin", "dower"]],
    provisions: [...at(MFLO, "10"), ...at(FAMILY, "5", "6")],
    terms: [term("dower", "Dower", "দেনমোহর"), term("family court dower maintenance", "Family Court: dower and maintenance", "পারিবারিক আদালত: দেনমোহর ও ভরণপোষণ"), term("dower limitation", "Time limit for a dower suit", "দেনমোহর মামলার তামাদি")],
  },
  {
    id: "maintenance",
    label: { en: "Maintenance of a wife and children", bn: "স্ত্রী-সন্তানের ভরণপোষণ" },
    all: [[...HUSBAND, "খোরপোষ", "ভরণপোষণ", "ভরণ", "khorposh", "khorpos", "voronposhon", "maintenance", "alimony"], ["খোরপোষ", "ভরণপোষণ", "ভরণ", "খরচ", "khoroch", "khorch", "khorposh", "khorpos", "voronposhon", "maintenance", "alimony", "support", "left"]],
    not: ["পিতা", "বাবা", "মা", "parents", "ma", "baba"],
    provisions: [...at(MFLO, "9"), ...at(FAMILY, "5", "21")],
    terms: [term("maintenance wife", "Wife’s maintenance", "স্ত্রীর ভরণপোষণ"), term("child maintenance", "Children’s maintenance", "সন্তানের ভরণপোষণ"), term("past maintenance", "Past maintenance", "অতীত ভরণপোষণ")],
  },
  {
    id: "parents",
    label: { en: "Maintenance of parents", bn: "পিতা-মাতার ভরণপোষণ" },
    all: [["পিতা", "বাবা", "মা", "মাকে", "baba", "ma", "make", "parents", "father", "mother"], ["ভরণপোষণ", "ভরণ", "খরচ", "দেখে", "khoroch", "voronposhon", "dekhe", "maintenance"]],
    not: ["স্বামী", "shami", "husband", "wife", "স্ত্রী"],
    provisions: at("parents-maintenance-act-2013", "3", "5", "7"),
    terms: [term("maintenance parents", "Maintenance of parents", "পিতা-মাতার ভরণপোষণ")],
  },
  {
    id: "dowry",
    label: { en: "Dowry demand and torture for dowry", bn: "যৌতুক দাবি ও যৌতুকের জন্য নির্যাতন" },
    all: [["যৌতুক", "joutuk", "jowtuk", "jautuk", "dowry"]],
    provisions: [...at("dowry-prohibition-act-2018", "3"), ...at(WOMEN, "11")],
    terms: [term("dowry demand", "Demand of dowry", "যৌতুক দাবি"), term("section 11 nari shishu", "Hurt for dowry", "যৌতুকের জন্য নির্যাতন"), term("dowry death", "Death for dowry", "যৌতুকের জন্য মৃত্যু")],
  },
  {
    id: "domestic-violence",
    label: { en: "Violence in the home", bn: "পারিবারিক সহিংসতা" },
    all: [[...HUSBAND, "শ্বশুর", "শাশুড়ি", "sosur", "shoshur", "shashuri", "in-laws", "laws"], ["মারে", "মারধর", "মারছে", "নির্যাতন", "অত্যাচার", "mare", "mardhor", "marse", "marche", "nirjaton", "ottachar", "beat", "hit", "tortur", "abus", "violen"]],
    provisions: [...at(DV, "3", "14", "15"), ...at(WOMEN, "11"), ...at(PC, "323")],
    terms: [term("wife torture husband", "Torture by a husband", "স্বামীর নির্যাতন"), term("dowry demand", "Demand of dowry", "যৌতুক দাবি")],
  },
  {
    id: "second-marriage",
    label: { en: "Second marriage without permission", bn: "অনুমতি ছাড়া দ্বিতীয় বিয়ে" },
    all: [["দ্বিতীয়", "২য়", "আরেক", "আবার", "2nd", "second", "ditio", "ditiyo", "dwitio", "arek", "abar", "another"], ["বিয়ে", "বিবাহ", "biye", "bie", "bibaho", "marriage", "married", "marry"]],
    provisions: at(MFLO, "6"),
    terms: [term("second marriage", "Second marriage", "দ্বিতীয় বিবাহ")],
  },
  {
    id: "custody",
    label: { en: "Custody and guardianship of children", bn: "সন্তানের হেফাজত ও অভিভাবকত্ব" },
    all: [["সন্তান", "বাচ্চা", "ছেলে", "মেয়ে", "শিশু", "sontan", "shontan", "baccha", "bacha", "chele", "meye", "child", "children", "kid", "kids", "son", "daughter"], ["হেফাজত", "কাস্টডি", "জিম্মা", "অভিভাবক", "কার কাছে", "hefajot", "hefazot", "custody", "guardian", "ovivabok", "kar kache"]],
    provisions: [...at("guardians-and-wards-act-1890", "25", "17", "7"), ...at(FAMILY, "5")],
    terms: [term("custody minor", "Custody of a minor", "নাবালকের হেফাজত"), term("custody minor welfare", "Welfare of the minor", "নাবালকের কল্যাণ"), term("guardian minor", "Guardianship", "অভিভাবকত্ব")],
  },
  {
    id: "divorce",
    label: { en: "Divorce and its notice", bn: "তালাক ও তালাকের নোটিশ" },
    all: [["তালাক", "ডিভোর্স", "talak", "talaq", "divorce", "divorc", "devorce"]],
    provisions: [...at(MFLO, "7", "8"), ...at(FAMILY, "5")],
    terms: [term("talaq", "Talaq", "তালাক"), term("divorce", "Divorce", "বিবাহ বিচ্ছেদ"), term("khula", "Khula", "খোলা তালাক")],
  },
  {
    id: "child-marriage",
    label: { en: "Child marriage", bn: "বাল্যবিবাহ" },
    all: [["বাল্যবিবাহ", "বাল্য", "balyo", "ballo", "balla", "child marriage", "underage marriage"]],
    provisions: at("child-marriage-restraint-act-2017", "5", "7", "8", "9"),
    terms: [term("child marriage", "Child marriage", "বাল্যবিবাহ")],
  },
  {
    id: "cheque",
    draft: "cheque-dishonour-notice",
    label: { en: "Dishonoured cheque", bn: "চেক ডিজঅনার" },
    all: [["চেক", "cheque", "chek", "check", "cek"], ["বাউন্স", "ডিজঅনার", "ডিসঅনার", "ফেরত", "প্রত্যাখ্যা", "টাকা নেই", "bounce", "bouns", "dishon", "dison", "dizon", "ferot", "taka nai", "taka nei", "mamla", "মামলা"]],
    provisions: at("negotiable-instruments-act-1881", "138", "138A", "140", "141"),
    terms: [term("cheque dishonour 138", "Dishonour of a cheque", "চেক ডিজঅনার"), term("cheque notice thirty days", "The notice for payment", "টাকা চেয়ে নোটিশ"), term("138 negotiable quash", "Quashing a cheque case", "চেকের মামলা বাতিল")],
  },
  {
    id: "wages",
    draft: "unpaid-wages",
    label: { en: "Unpaid wages", bn: "বেতন বা মজুরি না দেওয়া" },
    all: [["বেতন", "মজুরি", "মজুরী", "ওভারটাইম", "beton", "bethon", "mojuri", "salary", "wage", "wages", "overtime"], ["দেয়", "দিচ্ছে", "বাকি", "বকেয়া", "পাই", "আটকে", "dey", "dei", "dicche", "diche", "baki", "bokeya", "pai", "atke", "unpaid", "pay", "paid", "paying", "late", "due"]],
    provisions: at(LABOUR, "123", "132", "108", "213"),
    terms: [term("labour court worker", "Labour Court", "শ্রম আদালত"), term("wages", "Wages", "মজুরি")],
  },
  {
    id: "fired",
    draft: "labour-grievance",
    label: { en: "Losing a job: termination and dismissal", bn: "চাকরি থেকে বাদ দেওয়া ও বরখাস্ত" },
    all: [JOB, ["বের", "বাদ", "ছাঁটাই", "ছাটাই", "বরখাস্ত", "চাকরিচ্যুত", "অপসারণ", "ber", "bad", "chatai", "satai", "borkhasto", "fired", "fire", "sack", "terminat", "dismiss", "laid", "layoff"]],
    provisions: at(LABOUR, "26", "20", "23", "24", "33"),
    terms: [term("dismissal misconduct", "Dismissal for misconduct", "অসদাচরণে বরখাস্ত"), term("termination service", "Termination of service", "চাকরির অবসান"), term("reinstatement", "Reinstatement", "চাকরিতে পুনর্বহাল"), term("labour court", "Labour Court", "শ্রম আদালত")],
  },
  {
    id: "maternity",
    label: { en: "Maternity leave and benefit", bn: "মাতৃত্বকালীন ছুটি ও সুবিধা" },
    all: [["মাতৃত্ব", "প্রসূতি", "গর্ভবতী", "matritto", "matrito", "matrittokalin", "prosuti", "maternity", "pregnant"], ["ছুটি", "সুবিধা", "বেতন", "চাকরি", "chuti", "suti", "subidha", "beton", "chakri", "leave", "benefit", "job", "fired"]],
    provisions: at(LABOUR, "46", "45", "50"),
    terms: [term("maternity", "Maternity benefit", "প্রসূতি কল্যাণ")],
  },
  {
    id: "arrest",
    label: { en: "Arrest without a warrant", bn: "পরোয়ানা ছাড়া গ্রেফতার" },
    all: [[...POLICE, "গ্রেফতার", "গ্রেপ্তার", "greftar", "grephtar", "arrest"], ["ওয়ারেন্ট", "পরোয়ানা", "ধরে", "আটক", "গ্রেফতার", "গ্রেপ্তার", "warrant", "warent", "dhore", "dhorse", "dhorche", "atok", "greftar", "grephtar", "arrest", "detain", "pick"]],
    provisions: [...at(CRPC, "54", "61", "167"), ...at("constitution-1972", "33")],
    terms: [term("police remand", "Police remand", "পুলিশ রিমান্ড"), term("illegal detention", "Illegal detention", "বেআইনি আটক"), term("arrest without warrant", "Arrest without a warrant", "পরোয়ানা ছাড়া গ্রেফতার")],
  },
  {
    id: "police-refuse",
    label: { en: "Police won’t take a case or GD", bn: "থানা মামলা বা জিডি নিচ্ছে না" },
    all: [[...POLICE, "থানা", "থানায়", "thana", "thanay"], ["নেয়", "নিচ্ছে", "নিতে", "নেয়নি", "ney", "nei", "nicche", "niche", "nite", "neyni", "refus", "জিডি", "gd"]],
    provisions: at(CRPC, "154", "200", "156"),
    terms: [term("complaint magistrate section 200", "Complaint to a Magistrate", "ম্যাজিস্ট্রেটের কাছে নালিশ"), term("first information report delay", "Delay in lodging an FIR", "এজাহারে বিলম্ব")],
  },
  {
    id: "anticipatory-bail",
    label: { en: "Anticipatory bail", bn: "আগাম জামিন" },
    all: [["আগাম", "agam", "anticipatory"], ["জামিন", "jamin", "bail"]],
    provisions: at(CRPC, "498", "497"),
    terms: [term("anticipatory bail", "Anticipatory bail", "আগাম জামিন")],
  },
  {
    id: "bail",
    label: { en: "Bail", bn: "জামিন" },
    all: [["জামিন", "jamin", "zamin", "bail"]],
    provisions: at(CRPC, "498", "497", "496"),
    terms: [term("bail section 498", "Bail in the High Court Division", "হাইকোর্টে জামিন"), term("cancellation bail", "Cancelling bail", "জামিন বাতিল"), term("anticipatory bail", "Anticipatory bail", "আগাম জামিন")],
  },
  {
    id: "false-case",
    label: { en: "A false case", bn: "মিথ্যা মামলা" },
    all: [["মিথ্যা", "মিথ্যে", "হয়রানি", "mittha", "mitha", "mithya", "false", "fake"], ["মামলা", "কেস", "অভিযোগ", "mamla", "case", "kes", "ovijog", "allegation"]],
    provisions: [...at(PC, "211"), ...at(CRPC, "250", "561A"), ...at(WOMEN, "17")],
    terms: [term("false case quash 561A", "Quashing a case", "মামলা বাতিল"), term("false implication", "False implication", "মিথ্যা জড়ানো"), term("abuse process court", "Abuse of the process of court", "আদালতের কার্যক্রমের অপব্যবহার")],
  },
  {
    id: "blackmail",
    label: { en: "Online blackmail and private pictures", bn: "অনলাইনে ব্ল্যাকমেইল ও ব্যক্তিগত ছবি ছড়ানো" },
    all: [["ছবি", "ভিডিও", "ফেসবুক", "অনলাইন", "ব্ল্যাকমেইল", "chobi", "sobi", "video", "facebook", "fb", "online", "blackmail", "photo", "picture", "nude"], ["ব্ল্যাকমেইল", "ছড়ি", "ভাইরাল", "হুমকি", "ছেড়ে", "blackmail", "blakmail", "chori", "viral", "humki", "threat", "leak", "harass", "হয়রানি", "hoyrani"]],
    provisions: [...at(CYBER, "25", "22"), ...at("pornography-control-act-2012", "8"), ...at(PC, "506", "509")],
    terms: [term("pornography", "Pornography control", "পর্নোগ্রাফি নিয়ন্ত্রণ"), term("digital security", "Digital security", "ডিজিটাল নিরাপত্তা")],
  },
  {
    id: "hacked",
    label: { en: "A hacked account and online fraud", bn: "আইডি হ্যাক ও অনলাইন প্রতারণা" },
    all: [["হ্যাক", "আইডি", "বিকাশ", "নগদ", "অনলাইন", "hack", "hacked", "bkash", "bikash", "nagad", "online"], ["হ্যাক", "প্রতারণা", "প্রতারক", "ঠক", "টাকা নিয়ে", "hack", "hacked", "protarona", "protarok", "fraud", "scam", "cheat", "taka niye"]],
    provisions: [...at(CYBER, "18", "21", "22"), ...at(PC, "420"), ...at(CONSUMER, "45")],
    terms: [term("cheating", "Cheating", "প্রতারণা"), term("digital security", "Digital security", "ডিজিটাল নিরাপত্তা")],
  },
  {
    id: "abroad-fraud",
    label: { en: "Cheated over a job abroad", bn: "বিদেশ পাঠানোর নামে প্রতারণা" },
    all: [["বিদেশ", "দালাল", "ভিসা", "এজেন্সি", "bidesh", "bides", "dalal", "visa", "abroad", "manpower"], ["টাকা", "প্রতারণা", "পাঠা", "taka", "protarona", "patha", "money", "cheat", "fraud", "scam"]],
    provisions: [...at(OVERSEAS, "31", "33", "41", "43"), ...at(PC, "420")],
    terms: [term("manpower", "Manpower agencies", "জনশক্তি রপ্তানি"), term("overseas employment", "Overseas employment", "বৈদেশিক কর্মসংস্থান"), term("recruiting", "Recruiting agents", "রিক্রুটিং এজেন্ট")],
  },
  {
    id: "money-owed",
    draft: "money-demand-notice",
    label: { en: "Money lent and not returned", bn: "পাওনা টাকা ফেরত না পাওয়া" },
    all: [["টাকা", "পাওনা", "ধার", "taka", "tk", "paona", "pawna", "dhar", "money", "loan"], ["ফেরত", "ধার", "পাওনা", "দেয় না", "দিচ্ছে না", "আত্মসাৎ", "মেরে", "ferot", "dhar", "paona", "pawna", "dey na", "dei na", "dicche na", "attosat", "mere", "back", "return", "lent", "owe"]],
    not: ["ব্যাংক", "bank", "ভাড়া", "vara", "বেতন", "beton"],
    provisions: [...at(PC, "406", "420"), ...at("contract-act-1872", "73"), ...at(CRPC, "200")],
    terms: [term("money suit recovery", "Suit for money", "টাকা আদায়ের মামলা"), term("breach of trust 406 420", "Breach of trust and cheating", "বিশ্বাসভঙ্গ ও প্রতারণা"), term("civil dispute criminal proceeding", "Civil dispute or crime?", "দেওয়ানি বিরোধ না অপরাধ")],
  },
  {
    id: "bank-loan",
    label: { en: "Bank loan default and auction", bn: "ব্যাংক ঋণ খেলাপি ও নিলাম" },
    all: [["ব্যাংক", "ঋণ", "লোন", "bank", "loan", "rin"], ["খেলাপি", "নিলাম", "মামলা", "শোধ", "khelapi", "nilam", "mamla", "shodh", "sodh", "default", "auction", "case", "repay"]],
    provisions: at("money-loan-court-act-2003", "6", "12", "33", "34", "41"),
    terms: [term("artha rin auction", "Auction under the Money Loan Court Act", "অর্থঋণ আদালতে নিলাম"), term("money loan court", "Money Loan Court", "অর্থঋণ আদালত"), term("civil detention artha rin", "Civil detention", "দেওয়ানি আটকাদেশ")],
  },
  {
    id: "consumer",
    draft: "consumer-complaint",
    label: { en: "Cheated as a buyer", bn: "ক্রেতা হিসেবে ঠকা" },
    all: [["পণ্য", "দোকান", "খাবার", "ওষুধ", "ঔষধ", "ভোক্তা", "মেয়াদ", "অর্ডার", "ponno", "dokan", "khabar", "oshudh", "osudh", "vokta", "meyad", "order", "product", "shop", "seller", "consumer", "expired"], ["ভেজাল", "বেশি", "মেয়াদ", "নকল", "ঠক", "অভিযোগ", "দেয়নি", "অধিকার", "vejal", "bhejal", "besi", "beshi", "meyad", "nokol", "ovijog", "deyni", "odhikar", "fake", "expired", "overcharg", "complain", "cheat", "refund", "rights"]],
    provisions: at(CONSUMER, "76", "60", "40", "45", "51"),
    terms: [term("consumer rights protection", "Consumer rights", "ভোক্তা অধিকার")],
  },
  {
    id: "accident",
    label: { en: "Road accident and compensation", bn: "সড়ক দুর্ঘটনা ও ক্ষতিপূরণ" },
    all: [["দুর্ঘটনা", "এক্সিডেন্ট", "অ্যাক্সিডেন্ট", "durghotona", "accident", "aksident"], ["সড়ক", "গাড়ি", "বাস", "ট্রাক", "ক্ষতিপূরণ", "মামলা", "মারা", "sorok", "gari", "bas", "bus", "truck", "khotipuron", "mamla", "mara", "road", "car", "compensation", "killed"]],
    not: ["কারখানা", "factory", "karkhana", "শ্রমিক", "sromik"],
    provisions: [...at("road-transport-act-2018", "52", "98", "105"), ...at(PC, "304B", "338A")],
    terms: [term("road accident", "Road accident", "সড়ক দুর্ঘটনা"), term("negligence compensation", "Compensation for negligence", "অবহেলার ক্ষতিপূরণ"), term("rash negligent driving", "Rash and negligent driving", "বেপরোয়া গাড়ি চালানো")],
  },
  {
    id: "medical",
    label: { en: "Wrong treatment and medical negligence", bn: "ভুল চিকিৎসা ও চিকিৎসায় অবহেলা" },
    all: [["ডাক্তার", "চিকিৎস", "হাসপাতাল", "ক্লিনিক", "daktar", "doctor", "chikits", "cikits", "hospital", "haspatal", "clinic", "medical"], ["ভুল", "অবহেলা", "vul", "bhul", "obohela", "wrong", "negligen", "malpractice", "mistake"]],
    provisions: [...at(PC, "304A", "338"), ...at(CONSUMER, "53", "76")],
    terms: [term("negligence compensation", "Compensation for negligence", "অবহেলার ক্ষতিপূরণ")],
  },
  {
    id: "defamed",
    label: { en: "Defamation", bn: "মানহানি" },
    all: [["মানহানি", "বদনাম", "অপমান", "manhani", "manohani", "bodnam", "opoman", "defam"]],
    provisions: at(PC, "499", "500"),
    terms: [term("defamatory", "Defamation", "মানহানি")],
  },
  {
    id: "threat",
    draft: "gd-threat",
    label: { en: "Threats", bn: "হুমকি" },
    all: [["হুমকি", "humki", "humky", "threat", "threaten"]],
    provisions: [...at(PC, "503", "506"), ...at(CRPC, "107", "154")],
    terms: [term("criminal intimidation", "Criminal intimidation", "অপরাধমূলক ভীতি প্রদর্শন")],
  },
  {
    id: "legal-aid",
    label: { en: "Free legal aid", bn: "বিনা খরচে আইনি সহায়তা" },
    all: [["উকিল", "আইনজীবী", "আইনি", "মামলা", "ukil", "lawyer", "aini", "legal", "mamla"], ["বিনা", "ফ্রি", "সরকারি", "টাকা নেই", "সহায়তা", "bina", "free", "fri", "sorkari", "taka nai", "taka nei", "sohayota", "aid", "afford"]],
    provisions: at("legal-aid-services-act-2000", "16", "10", "15"),
    terms: [term("legal aid", "Legal aid", "আইনগত সহায়তা")],
  },
];

/* --------------------------------------------------------------- matching */

/** One spelling for what is typed two ways: ড় as one letter or two, Bangla digits, capitals, joiners. */
export const plain = (s: string) => latinDigits(s.normalize("NFC")).toLowerCase().replace(/[\u200c\u200d]/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

const BANGLA = /[\u0980-\u09ff]/;
/** Short stems ("ma", "ber", "fb", "মা") would begin too many other words, so they must be the whole word. */
const wholeWord = (stem: string) => (BANGLA.test(stem) ? [...stem].length <= 2 : stem.length <= 3);

function has(text: string, words: string[], stem: string): boolean {
  const s = plain(stem);
  if (s.includes(" ")) return ` ${text}`.includes(` ${s}`);
  return wholeWord(s) ? words.includes(s) : words.some((w) => w.startsWith(s));
}

/** The everyday problem a query describes, or null. */
export function findProblem(query: string): Problem | null {
  const text = plain(query);
  const words = text.split(" ");
  const any = (stems: string[]) => stems.some((s) => has(text, words, s));
  return PROBLEMS.find((p) => p.all.every(any) && !(p.not && any(p.not))) ?? null;
}
