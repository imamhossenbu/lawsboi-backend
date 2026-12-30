// What the court ordered, in its own words: the closing paragraph of a judgment that disposes of the case ("In the
// result, the appeal is dismissed…") and what goes with it. Lifted as printed, never summed up; null when none of the
// closing paragraphs plainly is one, so nobody is shown a guess.

const DONE =
  "dismissed|allowed|discharged|made absolute|disposed of|set aside|affirmed|upheld|rejected|acquitted|quashed|maintained|remanded|sent back|decreed|modified|confirmed|granted|reviewed|expunged|declared|vacated|stayed";
const BN_DONE = "খারিজ|মঞ্জুর|নিষ্পত্তি|চূড়ান্ত|চুড়ান্ত|বহাল|রদ|রহিত|খালাস|বাতিল|ডিসচার্জ|এ্যাবসলিউট|এবসলিউট|অ্যাবসলিউট";
const MATTER = "rules?(?: nisi)?|appeals?|petitions?|revisions?|suits?|applications?|references?|reviews?|proceedings?";

const NUMBER = String.raw`^[^\p{L}\p{N}]*(?:\p{N}{1,3}[.)।]\s*)?`;
/** Opens the way courts open their order. */
const OPENS = new RegExp(`${NUMBER}(?:in the (?:result|premises)|accordingly|as a result|resultantly|consequently|hence|thus|therefore|in fine|ফলাফল|ফলত|অতএব|অত্রএব|সুতরাং|এমতাবস্থায়|পরিশেষে)`, "iu");
/** "…the Rule is hereby discharged", anywhere in the paragraph. The present tense keeps out the case's history ("the suit was dismissed"). */
const DISPOSES = new RegExp(`\\b(?:${MATTER})\\b[^.;]{0,120}?\\b(?:is|are|stands?)\\s+(?:(?:hereby|thus|therefore|accordingly|also|summarily)\\s*,?\\s+)*(?:${DONE})\\b`, "i");
const DONE_ANY = new RegExp(`\\b(?:is|are|stands?|in the (?:affirmative|negative))\\b[^.;]{0,60}?\\b(?:${DONE})\\b`, "i");
/** "…আপীলটি মঞ্জুর করা হইল": done, not asked for or still to be done. */
const BN = new RegExp(`(?:${BN_DONE})[^।]{0,40}?(?:করা|দেওয়া|দেয়া|প্রদান)\\s*(?:হল|হলো|হ'ল|হইল|গেল)(?![\\p{L}\\p{M}])`, "u");
/** Housekeeping after the order, page furniture and signatures: the order ends before them. */
const AFTER =
  /^[^\p{L}\p{N}]*(?:\p{N}{1,3}[.)।]\s*)?(?:let (?:(?:a|the) )?(?:copy|copies|order)|sen[dt] (?:down|back)|communicate|the office|office is|transmit|i (?:fully )?agree|the lower court|l\.?c\.?r|before parting|অত্র (?:রায়|আদেশ)ের (?:অনুলিপি|কপি)|নথি|বিচারপতি|আমি একমত)|\bcop(?:y|ies) of (?:this|the) judgment\b|অনুলিপি|\bJ\s*[.:)]?\s*$|^[^\p{L}]*$/iu;

const CLOSING = 14;
const MAX_PARAGRAPHS = 8;
/** Of one paragraph that disposes of the case, and of the whole order. */
const MAX_LENGTH = 2_000;
const MAX_ORDER = 4_000;

/** The Rule as it was issued, or another judgment quoted: words of a case, not its order. */
const QUOTED = /^\s*["“”'‘]|\bcalling upon\b|\bshow cause\b|কারণ দর্শা/i;
/** What a side argued, or what the court below or another case held. */
const ARGUED = /\b(?:submits?|submitted|submissions? (?:of|that|made)|contends?|contended|argue[sd]?|prays?|prayed|learned (?:advocate|counsel|attorney|deputy|assistant)|reported in|it (?:has been|was) held|should be|observed that)\b|নিবেদন|বক্তব্য|বিজ্ঞ (?:আইনজীবী|এ্যাডভোকেট|অ্যাডভোকেট)/i;
/** A typist's initials, a running head, the order sheet's form ("Mossaddek/BO", "W.P. No. 15090 of 2016", "নম্বর …… ক্রমিক নং"). */
const FURNITURE = /^(?!.*[.।:;,]\s*$).{1,60}$|ক্রমিক নং\s+তারিখ|^হাইকোর্ট \S+ ফরম নং/;
/** The same, run on to the end of a paragraph. */
const TRAILING = /\s*(?:\bPage\s*\|?\s*\d*|হাইকোর্ট \S+ ফরম নং-?\s*\p{N}*)\s*$/u;

const disposes = (p: string) =>
  p.length <= MAX_LENGTH && !AFTER.test(p) && !QUOTED.test(p) && (OPENS.test(p) || !ARGUED.test(p)) && (DISPOSES.test(p) || (OPENS.test(p) && (DONE_ANY.test(p) || BN.test(p))) || (/রুল|আপীল|আপিল|দরখাস্ত|রিভিশন|মোকদ্দমা|রেফারেন্স/.test(p) && BN.test(p)));

export function finalOrder(paragraphs: string[]): string[] | null {
  const from = Math.max(0, paragraphs.length - CLOSING);
  const tail = paragraphs.slice(from).map((p) => p.replace(/\s+/g, " ").replace(TRAILING, "").trim()).filter((p) => p && (disposes(p) || !FURNITURE.test(p)));
  const last = tail.map(disposes).lastIndexOf(true);
  if (last < 0) return null;
  // The order may run over several paragraphs, the last only lifting a stay: go back to the one that opens it
  const near = tail.map((p, i) => (i >= last - 8 && i <= last && disposes(p) ? i : -1)).filter((i) => i >= 0);
  const at = near.find((i) => OPENS.test(tail[i]!)) ?? near[0]!;
  const out: string[] = [];
  let length = 0;
  for (const [i, p] of tail.entries()) {
    if (i < at) continue;
    // Housekeeping ends it, unless more of the order follows
    if (AFTER.test(p)) {
      if (i > last) break;
      continue;
    }
    if (out.length && (out.length === MAX_PARAGRAPHS || length + p.length > MAX_ORDER)) {
      // More of it than fits: say so, never pass a part off as the whole
      out.push("…");
      break;
    }
    out.push(p);
    length += p.length;
  }
  return out.length ? out : null;
}
