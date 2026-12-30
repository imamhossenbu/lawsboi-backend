import { describe, expect, it } from "vitest";
import { compared, judgeKey, reportKey } from "../src/modules/catalogue/compare.service.js";
import { finalOrder } from "../src/modules/catalogue/final-order.js";

describe("finalOrder", () => {
  it("quotes the order and stops before the housekeeping", () => {
    expect(finalOrder(["The suit was dismissed by the trial Court.", "In the result, the Rule is discharged.", "The order of stay stands vacated.", "Send down the lower Court’s records at once.", "Md. X, J:", "I agree."])).toEqual(["In the result, the Rule is discharged.", "The order of stay stands vacated."]);
  });
  it("goes back to where the order opens", () => {
    expect(finalOrder(["Facts.", "Accordingly, the appeal is allowed.", "The judgment and decree dated 1.1.2010 is hereby set aside.", "The suit is decreed.", "Communicate at once."])).toEqual(["Accordingly, the appeal is allowed.", "The judgment and decree dated 1.1.2010 is hereby set aside.", "The suit is decreed."]);
  });
  it("finds it inside a paragraph, and in Bangla", () => {
    expect(finalOrder(["33. For the discussion made above, we find no merit in the leave petitions and accordingly, the petitions are dismissed."])).toHaveLength(1);
    expect(finalOrder(["ঘটনা।", "অত্রএব আদেশ হয় যে, অত্র রুলটি বিনা খরচায় চুড়ান্ত করা হল।", "অত্র রায়ের অনুলিপিসহ নথি সংশ্লিষ্ট আদালতে প্রেরণ করা হউক।"])).toEqual(["অত্রএব আদেশ হয় যে, অত্র রুলটি বিনা খরচায় চুড়ান্ত করা হল।"]);
  });
  it("reads an order wholly in Bangla, and passes over running heads", () => {
    expect(finalOrder(["অতএব,", "ফলাফল,", "আপীলটি মঞ্জুর করা হইল। আপীলকারীকে খালাস দেওয়া হইল।", "বিচারপতি ফজলুর রহমানঃ"])).toEqual(["আপীলটি মঞ্জুর করা হইল। আপীলকারীকে খালাস দেওয়া হইল।"]);
    expect(finalOrder(["অতএব, অত্র আপীলটি মঞ্জুর করা হলো।", "নম্বর ................ ২০ ক্রমিক নং তারিখ নোট ও আদেশ", "দন্ডাদেশ বাতিল করা হলো। Page |"])).toEqual(["অতএব, অত্র আপীলটি মঞ্জুর করা হলো।", "দন্ডাদেশ বাতিল করা হলো।"]);
    expect(finalOrder(["In the result, the Rule is discharged.", "Mossaddek/BO", "No order as to costs."])).toEqual(["In the result, the Rule is discharged.", "No order as to costs."]);
  });
  it("never drops a part of the order in silence", () => {
    const form = "হাইকোর্ট ফৌজদারী ফরম নং- ৬";
    expect(finalOrder(["অতএব, অত্র আপীলটি মঞ্জুর করা হলো।", "দন্ডাদেশ বাতিল করা হলো।", form, "আপীলকারীগণকে খালাস প্রদান করা হলো।", "অত্র রায়ের অনুলিপি প্রেরণ করা হোক।"])).toEqual(["অতএব, অত্র আপীলটি মঞ্জুর করা হলো।", "দন্ডাদেশ বাতিল করা হলো।", "আপীলকারীগণকে খালাস প্রদান করা হলো।"]);
    const long = finalOrder(["In the result, the Rule is disposed of with directions:", ...Array.from({ length: 11 }, (_, i) => `(${i + 1}) The respondents shall do thing ${i + 1}.`)])!;
    expect(long).toHaveLength(9);
    expect(long.at(-1)).toBe("…");
  });
  it("doesn't take the Rule as issued for its order", () => {
    expect(finalOrder(["“Let a Rule be issued calling upon the respondents to show cause why the order is not declared void and the appeal is allowed.”"])).toBeNull();
  });
  it("never takes an argument, a wish or a direction for the order", () => {
    for (const p of [
      "The learned advocate further submits that this civil revision is discharged in such cases as the judgments conclusively establish title.",
      "The learned Judge is hereby directed to take steps so that the suit can be disposed of within six months.",
      "যেহেতু ইহা একটি অতি পুরাতন মামলা, আদালত কোনরূপ সময়ের দরখাস্ত মঞ্জুর না করিয়া মূল মামলাটি নিষ্পত্তি করিবেন।",
      "In 49 DLR 1 it was held that the appeal is dismissed for default.",
    ]) expect(finalOrder([p]), p).toBeNull();
  });
  it("doesn't take the case's history for its order", () => {
    expect(finalOrder(["The appeal was dismissed by the learned District Judge.", "The petitioner then moved this Court and obtained the Rule."])).toBeNull();
    expect(finalOrder([])).toBeNull();
  });
});

it("knows a judge and a report however they are printed", () => {
  expect(judgeKey("Mr. Justice Md. Ali Reza")).toBe(judgeKey("Md. Ali Reza, J"));
  expect(judgeKey("Syed Refaat Ahmed, J.")).toBe("syedrefaatahmed");
  expect(judgeKey("Hasan Foez Siddique, C.J")).toBe("hasanfoezsiddique");
  expect(reportKey("49 DLR (1997) AD 1")).toBe(reportKey("49 DLR(AD) (1997) 1"));
  expect(reportKey("36 DLR 206")).not.toBe(reportKey("36 DLR 207"));
});

describe("compared", () => {
  const law = (slug: string, n: string, kind = "section") => ({ law: slug, lawTitle: { en: slug, bn: slug }, readable: true, kind: kind as "section", n, rule: null });
  const make = (slug: string, over: object) => ({ slug, citation: slug, judges: [], laws: [], citations_referred: [], origin: null, parties: null, petition: false, body: [], ...over }) as never;
  const [a, b] = compared([
    make("a", { citation: "4 SCOB [2015] AD 28", judges: ["Md. Ali Reza, J", "X, J"], laws: [law("crpc", "439"), law("penal-code", "302"), law("cpc", "", "law")], citations_referred: ["36 DLR 206", "49 DLR (1997) AD 1", "49 DLR (AD) (1997) 1"] }),
    make("b", { judges: ["Mr. Justice Md. Ali Reza"], laws: [law("penal-code", "34"), law("crpc", "439")], citations_referred: ["49 DLR (AD) (1997) 1", "4 SCOB [2015] AD 28"], body: ["In the result, the appeal is allowed."] }),
  ]);
  it("marks what they share and puts it first", () => {
    expect(a!.bench).toEqual([{ text: "Md. Ali Reza, J", shared: true }, { text: "X, J", shared: false }]);
    expect(a!.laws.map((l) => [l.law, l.shared])).toEqual([["crpc", "provision"], ["penal-code", "law"], ["cpc", null]]);
    expect(b!.laws.map((l) => [l.law, l.shared])).toEqual([["crpc", "provision"], ["penal-code", "law"]]);
    expect(a!.precedents).toEqual([{ text: "49 DLR (1997) AD 1", shared: true }, { text: "36 DLR 206", shared: false }]);
  });
  it("says when one cites the other, and quotes the order or nothing", () => {
    expect(b!.cites).toEqual(["a"]);
    expect(a!.cites).toEqual([]);
    expect(b!.order).toEqual(["In the result, the appeal is allowed."]);
    expect(a!.order).toBeNull();
  });
});
