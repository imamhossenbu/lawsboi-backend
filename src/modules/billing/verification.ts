import multer from "multer";
import { badRequest, HttpError, unwrap } from "../../lib/errors.js";
import { db } from "../../lib/supabase.js";
import { putFile, storageConfigured } from "../../lib/storage.js";
import { ALLOWED_TYPES, MAX_FILE_BYTES } from "../support/schemas.js";

// A student's ID card, checked by the team along with the first Students payment. Once approved, it holds for
// every later renewal.

/** The plan that needs a verified student. */
export const STUDENT_PLAN = "students";

/** The ID card as the checkout form sends it: one PNG, JPEG, WebP, GIF or PDF file of up to 2 MB, held in memory
 * just long enough to go to storage. */
export const idCardUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: MAX_FILE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_TYPES.includes(file.mimetype)) cb(null, true);
    else cb(badRequest("The ID card must be an image or a PDF.", { idCard: "type" }));
  },
}).single("idCard");

export const idCardKey = (userId: string, paymentId: string) => `student-ids/${userId}/${paymentId}`;

export async function hasApprovedVerification(userId: string): Promise<boolean> {
  const { data } = await db.from("student_verifications").select("id").eq("user_id", userId).eq("status", "approved").limit(1);
  return (data?.length ?? 0) > 0;
}

/** Checkout's gate for the Students plan: only a reader the team has verified as a student (Dashboard → My plan →
 * Student verification) can buy it. Throws before any payment is made; never asks for a card at checkout now. */
export async function assertStudentCheckout(userId: string, planId: string, _input?: { university?: string; session?: string }, _file?: unknown): Promise<false> {
  if (planId !== STUDENT_PLAN || (await hasApprovedVerification(userId))) return false;
  // Grandfathered researcher subscribers keep their access until it lapses: no verification asked while current
  const { data: profile } = await db.from("profiles").select("plan_id").eq("id", userId).maybeSingle();
  if (profile?.plan_id === "researcher") return false;
  const { data: latest } = await db.from("student_verifications").select("status").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (latest?.status === "awaiting") throw new HttpError("forbidden", "Your student verification is still being reviewed.", { plan: "student_awaiting" });
  throw new HttpError("forbidden", "Verify that you're a student first (Dashboard → My plan → Student verification).", { plan: "student_unverified" });
}

/** Stores the card and records an awaiting verification for the payment. */
export async function createVerification(userId: string, paymentId: string, input: { university: string; session: string }, file: { buffer: Buffer; mimetype: string }): Promise<void> {
  const path = idCardKey(userId, paymentId);
  await putFile(path, file.buffer, file.mimetype);
  unwrap(await db.from("student_verifications").insert({ user_id: userId, payment_id: paymentId, university: input.university, session: input.session, id_card_path: path }).select("id").single());
}

export async function verificationOfPayment(paymentId: string): Promise<{ university: string; session: string; status: string } | null> {
  const { data } = await db.from("student_verifications").select("university,session,status").eq("payment_id", paymentId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data ?? null;
}

/** The same, for a page of payments at once. */
export async function verificationsOfPayments(paymentIds: string[]) {
  const out = new Map<string, { university: string; session: string; status: string }>();
  if (!paymentIds.length) return out;
  const rows = unwrap(await db.from("student_verifications").select("payment_id,university,session,status").in("payment_id", paymentIds));
  for (const r of rows) out.set(r.payment_id!, { university: r.university, session: r.session, status: r.status });
  return out;
}

/** The team's decision on the payment carries to the verification tied to it. Only an awaiting one changes: an
 * approved verification belongs to an older payment and stays. */
export async function reviewVerificationOf(paymentId: string, reviewerId: string | null, status: "approved" | "rejected") {
  await db.from("student_verifications").update({ status, reviewed_by: reviewerId, reviewed_at: new Date().toISOString() }).eq("payment_id", paymentId).eq("status", "awaiting");
}

/** The stored card of a payment, for the team's review. */
export async function idCardPathOf(paymentId: string): Promise<string | null> {
  const { data } = await db.from("student_verifications").select("id_card_path").eq("payment_id", paymentId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data?.id_card_path ?? null;
}
