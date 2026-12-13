import { randomUUID } from "node:crypto";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { badRequest, unwrap } from "../../../lib/errors.js";
import { deleteFile, putFile } from "../../../lib/storage.js";
import { db } from "../../../lib/supabase.js";
import { requirePermission, requireTeam } from "../../../middleware/auth.js";
import { parsed, validate } from "../../../middleware/validate.js";
import { logAudit } from "../../audit/service.js";
import { AD_PLACES, adSettingsSchema, dhakaToday, imagePath, isRunning, readAdSettings, type AdRow } from "../../ads/shared.js";

// The team's side of the ads: each place's mode (sponsor, AdSense, Lawsboi's own, off) with the AdSense ids and
// ads.txt, the sponsors' ads with their pictures and dates, and how often each was seen and clicked.

export const adminAdsRouter = Router();
adminAdsRouter.use(requireTeam, requirePermission("ads.view"));

const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

const image = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: MAX_IMAGE_BYTES },
  fileFilter: (_req, file, cb) => (IMAGE_TYPES[file.mimetype] ? cb(null, true) : cb(badRequest("The picture must be PNG, JPEG, WebP or GIF.", { image: "type" }))),
}).single("image");

type Totals = { views: number; clicks: number };

/** Views and clicks per ad: all time and the last 30 days. */
async function totals() {
  const since = new Date(Date.now() - 29 * 86400_000 + 6 * 3600_000).toISOString().slice(0, 10);
  const rows = unwrap(await db.from("ad_daily").select("ad_id,day,views,clicks").limit(100_000));
  const all = new Map<string, Totals>();
  const recent = new Map<string, Totals>();
  for (const r of rows) {
    for (const [map, keep] of [[all, true], [recent, r.day >= since]] as const) {
      if (!keep) continue;
      const t = map.get(r.ad_id) ?? { views: 0, clicks: 0 };
      t.views += r.views;
      t.clicks += r.clicks;
      map.set(r.ad_id, t);
    }
  }
  return { all, recent };
}

const adOf = (a: AdRow, t?: { all: Map<string, Totals>; recent: Map<string, Totals> }) => ({
  id: a.id,
  name: a.name,
  place: a.place,
  imageKey: a.image_key,
  image: imagePath(a.image_key),
  link: a.link,
  alt: a.alt,
  lang: a.lang,
  startsOn: a.starts_on,
  endsOn: a.ends_on,
  active: a.active,
  running: isRunning(a),
  createdAt: a.created_at,
  updatedAt: a.updated_at,
  ...(t && { total: t.all.get(a.id) ?? { views: 0, clicks: 0 }, last30: t.recent.get(a.id) ?? { views: 0, clicks: 0 } }),
});

adminAdsRouter.get("/", async (_req, res) => {
  const [rows, t, settings] = await Promise.all([db.from("ads").select("*").order("created_at", { ascending: false }), totals(), readAdSettings()]);
  res.json({ ads: unwrap(rows).map((a) => adOf(a, t)), settings, today: dhakaToday() });
});

/** Stores a picture for an ad; the ad itself is saved next with the returned key. */
adminAdsRouter.post("/image", requirePermission("ads.manage"), image, async (req, res) => {
  const file = req.file;
  if (!file) throw badRequest("Choose a picture.", { image: "required" });
  const key = `ads/${randomUUID()}.${IMAGE_TYPES[file.mimetype]}`;
  await putFile(key, file.buffer, file.mimetype);
  res.status(201).json({ imageKey: key, image: imagePath(key) });
});

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null);
const adSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    place: z.enum(AD_PLACES),
    imageKey: z.string().regex(/^ads\/[0-9a-f-]{36}\.(png|jpg|webp|gif)$/, "Upload a picture first."),
    link: z.url({ protocol: /^https?$/ }).max(1000),
    alt: z.string().trim().max(200).default(""),
    lang: z.enum(["all", "en", "bn"]).default("all"),
    startsOn: day,
    endsOn: day,
    active: z.boolean().default(true),
  })
  .refine((b) => !b.startsOn || !b.endsOn || b.startsOn <= b.endsOn, { message: "The end date is before the start.", path: ["endsOn"] });
type AdBody = z.infer<typeof adSchema>;

const rowOf = (b: AdBody) => ({ name: b.name, place: b.place, image_key: b.imageKey, link: b.link, alt: b.alt, lang: b.lang, starts_on: b.startsOn, ends_on: b.endsOn, active: b.active });
const label = (a: AdRow) => ({ en: a.name, bn: a.name });

adminAdsRouter.post("/", requirePermission("ads.manage"), validate("body", adSchema), async (req, res) => {
  const a = unwrap(await db.from("ads").insert(rowOf(req.body as AdBody)).select("*").single());
  await logAudit(req, { action: "ad.create", target: { type: "ad", id: a.id, label: label(a) } });
  res.status(201).json({ ad: adOf(a) });
});

const idParam = z.object({ id: z.uuid() });
const find = async (id: string) => unwrap(await db.from("ads").select("*").eq("id", id).maybeSingle(), "That ad");

adminAdsRouter.patch("/:id", requirePermission("ads.manage"), validate("params", idParam), validate("body", adSchema), async (req, res) => {
  const before = await find(parsed<{ id: string }>(req, "params").id);
  const a = unwrap(await db.from("ads").update(rowOf(req.body as AdBody)).eq("id", before.id).select("*").single());
  if (before.image_key !== a.image_key) await deleteFile(before.image_key).catch(() => undefined);
  await logAudit(req, { action: "ad.edit", target: { type: "ad", id: a.id, label: label(a) } });
  res.json({ ad: adOf(a) });
});

adminAdsRouter.delete("/:id", requirePermission("ads.manage"), validate("params", idParam), async (req, res) => {
  const a = await find(parsed<{ id: string }>(req, "params").id);
  await db.from("ads").delete().eq("id", a.id);
  await deleteFile(a.image_key).catch(() => undefined);
  await logAudit(req, { action: "ad.delete", target: { type: "ad", id: a.id, label: label(a) } });
  res.status(204).end();
});

/** One ad's last 30 days, day by day (days with nothing are zero), for its report. */
adminAdsRouter.get("/:id/daily", validate("params", idParam), async (req, res) => {
  const a = await find(parsed<{ id: string }>(req, "params").id);
  const today = dhakaToday();
  const days = Array.from({ length: 30 }, (_, i) => new Date(Date.parse(today) - (29 - i) * 86400_000).toISOString().slice(0, 10));
  const rows = unwrap(await db.from("ad_daily").select("day,views,clicks").eq("ad_id", a.id).gte("day", days[0]!));
  const byDay = new Map(rows.map((r) => [r.day, r]));
  res.json({ ad: adOf(a), days: days.map((d) => ({ day: d, views: byDay.get(d)?.views ?? 0, clicks: byDay.get(d)?.clicks ?? 0 })) });
});

adminAdsRouter.put("/settings", requirePermission("ads.manage"), validate("body", adSettingsSchema), async (req, res) => {
  const value = req.body as z.infer<typeof adSettingsSchema>;
  unwrap(await db.from("site_settings").upsert({ key: "ads", value, updated_by: req.member!.id, updated_at: new Date().toISOString() }).select("key").single());
  await logAudit(req, { action: "settings.ads", target: { type: "settings", id: "ads", label: { en: "Ads", bn: "বিজ্ঞাপন" } } });
  res.json({ settings: await readAdSettings() });
});
