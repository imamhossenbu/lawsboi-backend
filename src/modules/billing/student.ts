import { randomUUID } from "node:crypto";
import multer from "multer";
import { env } from "../../config/env.js";
import { badRequest, conflict, HttpError, notFound, unwrap } from "../../lib/errors.js";
import { sendMail } from "../../lib/mail/send.js";
import { studentOutcomeMail, studentReasonText, type StudentRejectReason } from "../../lib/mail/templates/student.js";
import { notifyReader } from "../../lib/notify.js";
import { putFile, signedFileUrl, storageConfigured } from "../../lib/storage.js";
import { db } from "../../lib/supabase.js";
import type { Tables } from "../../types/database.js";
import type { ProfileRow } from "../../types/rows.js";
import { consumeCode, issueCode } from "../auth/service.js";
import { ALLOWED_TYPES, MAX_FILE_BYTES } from "../support/schemas.js";

// Student verification on its own, before checkout. The reader gives their full name (it must match the account),
// university, session, a university email confirmed with a code, and a document: the student ID card, or a
// transcript or fee receipt when there is no card. The team approves or rejects it; a student with no university
// email talks to support and the team approves them by hand. Only an approved student can buy the Students plan.

export type VerificationRow = Tables<"student_verifications">;
export const docTypes = ["id_card", "transcript", "fee_receipt"] as const;
export type DocType = (typeof docTypes)[number];
export const rejectReasons = ["name_mismatch", "unclear_document", "not_student", "expired", "other"] as const satisfies readonly StudentRejectReason[];

/** A university address: …edu, …edu.bd, …ac.bd, …ac.uk and the like. */
export function isUniversityEmail(email: string) {
  const domain = email.trim().toLowerCase().split("@")[1] ?? "";
  return /(^|\.)(edu|ac)\.[a-z]{2,3}$/.test(domain) || /(^|\.)edu$/.test(domain);
}

/** Names compared loosely: case, dots and extra spaces don't matter. */
export const sameName = (a: string, b: string) => {
  const n = (s: string) => s.toLowerCase().replace(/[.,]/g, " ").replace(/\s+/g, " ").trim();
  return n(a) !== "" && n(a) === n(b);
};
export const nameMatches = (fullName: string, profile: Pick<ProfileRow, "name" | "name_bn">) => sameName(fullName, profile.name) || (!!profile.name_bn && sameName(fullName, profile.name_bn));

/** The document as the form sends it: one image or PDF of up to 2 MB. */
export const studentDocUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: MAX_FILE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_TYPES.includes(file.mimetype)) cb(null, true);
    else cb(badRequest("The document must be an image or a PDF.", { document: "type" }));
  },
}).single("document");

/** A verification as both sites read it. */
export function verificationOf(v: VerificationRow) {
  return {
    id: v.id,
    status: v.status as "awaiting" | "approved" | "rejected",
    fullName: v.full_name,
    university: v.university,
    session: v.session,
    uniEmail: v.uni_email || null,
    uniEmailVerified: !!v.uni_email_verified_at,
    docType: (v.doc_type as DocType | "none") ?? "id_card",
    hasDocument: !!v.id_card_path,
    source: v.source as "checkout" | "self" | "manual",
    reason: (v.reason as StudentRejectReason | null) ?? null,
    reasonText: v.status === "rejected" ? studentReasonText(v.reason as StudentRejectReason | null) : null,
    note: v.note || null,
    submitted: v.created_at,
    reviewed: v.reviewed_at,
  };
}

/** The reader's newest verification, or null. */
export async function latestVerification(userId: string) {
  const { data } = await db.from("student_verifications").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data;
}

/** Sends the code that confirms the university email. */
export async function sendStudentEmailCode(user: ProfileRow, email: string) {
  const address = email.trim().toLowerCase();
  if (!isUniversityEmail(address)) throw badRequest("Use your university email (it usually ends in .edu, .edu.bd or .ac.bd).", { uniEmail: "not_university" });
  const taken = await db.from("student_verifications").select("id").eq("uni_email", address).eq("status", "approved").neq("user_id", user.id).limit(1);
  if (taken.data?.length) throw conflict("That university email is already used by another account.", { uniEmail: "taken" });
  await issueCode(address, "student", user.lang);
}

export interface StudentInput {
  fullName: string;
  university: string;
  session: string;
  uniEmail: string;
  code: string;
  docType: DocType;
}

/** The reader sends their verification: the email code is used up, the document stored, and the team asked. */
export async function submitVerification(user: ProfileRow, input: StudentInput, file: { buffer: Buffer; mimetype: string } | undefined) {
  const latest = await latestVerification(user.id);
  if (latest?.status === "approved") throw conflict("You're already verified as a student.", { status: "approved" });
  if (latest?.status === "awaiting") throw conflict("Your verification is being reviewed.", { status: "awaiting" });
  const problems: Record<string, string> = {};
  if (!nameMatches(input.fullName, user)) problems.fullName = "mismatch";
  if (!isUniversityEmail(input.uniEmail)) problems.uniEmail = "not_university";
  if (!file) problems.document = "required";
  if (Object.keys(problems).length)
    throw badRequest(problems.fullName ? "Your full name must match the name on your account (change it in Settings if needed)." : "Check the highlighted fields.", problems);
  if (!storageConfigured()) throw new HttpError("unavailable", "Uploads are unavailable right now. Try again later.");
  const address = input.uniEmail.trim().toLowerCase();
  await consumeCode(address, "student", input.code.trim());
  const path = `student-ids/${user.id}/${randomUUID()}`;
  await putFile(path, file!.buffer, file!.mimetype);
  return unwrap(
    await db
      .from("student_verifications")
      .insert({
        user_id: user.id,
        full_name: input.fullName.trim(),
        university: input.university.trim(),
        session: input.session.trim(),
        uni_email: address,
        uni_email_verified_at: new Date().toISOString(),
        doc_type: input.docType,
        id_card_path: path,
        source: "self",
      })
      .select("*")
      .single(),
  );
}

/* ------------------------------------------------------------------ team */

export async function findVerification(id: string) {
  return unwrap(await db.from("student_verifications").select("*").eq("id", id).maybeSingle(), "That verification");
}

async function tellReader(v: VerificationRow, outcome: "approved" | "rejected") {
  const profile = (await db.from("profiles").select("*").eq("id", v.user_id).maybeSingle()).data;
  if (!profile) return;
  const lang = profile.lang;
  const url = `${env.READER_URL}${lang === "bn" ? "/bn" : ""}${outcome === "approved" ? "/checkout?plan=students" : "/dashboard/plan/student"}`;
  const reason = (v.reason as StudentRejectReason | null) ?? null;
  void sendMail({ to: profile.email, ...studentOutcomeMail({ name: (lang === "bn" && profile.name_bn) || profile.name, url, outcome, reason, note: v.note || undefined }, lang) }).catch(() => undefined);
  const why = studentReasonText(reason);
  void notifyReader(profile.id, {
    kind: outcome === "approved" ? "payment_verified" : "payment_rejected",
    title: outcome === "approved" ? { en: "You're verified as a student", bn: "আপনি শিক্ষার্থী হিসেবে যাচাইকৃত" } : { en: "Student verification not approved", bn: "শিক্ষার্থী যাচাই অনুমোদিত হয়নি" },
    body: outcome === "approved" ? { en: "You can now take the Students plan.", bn: "এখন আপনি স্টুডেন্টস প্ল্যান নিতে পারবেন।" } : { en: `Reason: ${why.en}`, bn: `কারণ: ${why.bn}` },
    link: outcome === "approved" ? "/checkout?plan=students" : "/dashboard/plan/student",
  });
}

export async function approveVerification(v: VerificationRow, reviewerId: string | null, note?: string) {
  if (v.status !== "awaiting") throw conflict("That verification has already been reviewed.");
  const row = unwrap(await db.from("student_verifications").update({ status: "approved", reviewed_by: reviewerId, reviewed_at: new Date().toISOString(), reason: null, note: note?.trim() ?? v.note }).eq("id", v.id).select("*").single());
  await tellReader(row, "approved");
  return row;
}

export async function rejectVerification(v: VerificationRow, reviewerId: string | null, reason: StudentRejectReason, note?: string) {
  if (v.status !== "awaiting") throw conflict("That verification has already been reviewed.");
  const row = unwrap(await db.from("student_verifications").update({ status: "rejected", reviewed_by: reviewerId, reviewed_at: new Date().toISOString(), reason, note: note?.trim() ?? "" }).eq("id", v.id).select("*").single());
  await tellReader(row, "rejected");
  return row;
}

/** A student with no university email, checked by support: the team approves them by hand. */
export async function approveManually(input: { email: string; fullName?: string; university: string; session?: string; note?: string }, reviewerId: string | null) {
  const profile = (await db.from("profiles").select("*").ilike("email", input.email.trim()).limit(1).maybeSingle()).data;
  if (!profile) throw badRequest("No reader has an account with that email.", { email: "unknown" });
  const latest = await latestVerification(profile.id);
  if (latest?.status === "approved") throw conflict("That reader is already verified as a student.", { email: "approved" });
  // An awaiting one is settled by this decision rather than left behind
  if (latest?.status === "awaiting") await db.from("student_verifications").update({ status: "rejected", reason: "other", note: "Replaced by a manual approval", reviewed_by: reviewerId, reviewed_at: new Date().toISOString() }).eq("id", latest.id);
  const row = unwrap(
    await db
      .from("student_verifications")
      .insert({
        user_id: profile.id,
        full_name: input.fullName?.trim() || profile.name,
        university: input.university.trim(),
        session: input.session?.trim() ?? "",
        doc_type: "none",
        id_card_path: null,
        source: "manual",
        status: "approved",
        note: input.note?.trim() ?? "",
        reviewed_by: reviewerId,
        reviewed_at: new Date().toISOString(),
      })
      .select("*")
      .single(),
  );
  await tellReader(row, "approved");
  return { row, profile };
}

/** A short-lived link to the document, for the team's review. */
export async function documentUrl(v: VerificationRow) {
  if (!v.id_card_path) throw notFound("A document for this verification");
  return signedFileUrl(v.id_card_path, `student-document-${v.id.slice(0, 8)}`, 600, true);
}
