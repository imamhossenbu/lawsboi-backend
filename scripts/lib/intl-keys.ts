// What makes two rows the same international instrument or case, for the imports and the duplicate check.

/** An instrument's name in a common form: no accents, case, punctuation, bracketed short names ("(CAT)",
 * "(Montreal Convention, 1999)") or filler words — plus its year, so the Montreal Conventions of 1971 and 1999 stay
 * apart while "Convention against Torture … (CAT)" and "Convention against Torture …" meet. */
export function normalName(name: string) {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[’'`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\b(the|of|a|an|and|on|in|for|to|its|with|relating|concerning|respecting|united nations|un)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const instrumentKey = (name: string, year: number | null) => `${normalName(name)}|${year ?? ""}`;

/** A case: its court, its reference and its name. */
export const caseKey = (court: string, ref: string, name: string) => `${court}|${ref.trim().toLowerCase()}|${normalName(name)}`;
