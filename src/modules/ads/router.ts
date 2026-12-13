import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { notFound, unwrap } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { getFile } from "../../lib/storage.js";
import { db } from "../../lib/supabase.js";
import { parsed, validate } from "../../middleware/validate.js";
import { AD_PLACES, imagePath, isRunning, readAdSettings } from "./shared.js";

// The public side of the ads: what each place on a news story shows, the pictures, the click-through (counted, then
// sent on to the sponsor) and the views the reader site reports. Who sees ads at all (not paid plans) is the site's call.

export const adsRouter = Router();

/** Each place's mode and its running sponsor ads, the AdSense ids, and the ads.txt lines. */
adsRouter.get("/", async (_req, res) => {
  const [settings, rows] = await Promise.all([readAdSettings(), db.from("ads").select("*").eq("active", true)]);
  const running = unwrap(rows).filter((a) => isRunning(a));
  res.json({
    places: Object.fromEntries(
      AD_PLACES.map((place) => [
        place,
        {
          mode: settings.places[place],
          ads: running.filter((a) => a.place === place).map((a) => ({ id: a.id, image: imagePath(a.image_key), link: `/ads/${a.id}/go`, alt: a.alt, lang: a.lang })),
          adsenseSlot: settings.adsense.slots[place] || null,
        },
      ]),
    ),
    adsenseClient: settings.adsense.client || null,
    adsTxt: settings.adsTxt,
  });
});

const fileParam = z.object({ file: z.string().regex(/^[0-9a-f-]{36}\.(png|jpe?g|webp|gif)$/) });
// Pictures never change under a name (a new picture gets a new name), so a small memory cache spares storage
const pictures = new Map<string, { body: Buffer; contentType: string }>();

adsRouter.get("/image/:file", validate("params", fileParam), async (req, res) => {
  const { file } = parsed<{ file: string }>(req, "params");
  let picture = pictures.get(file);
  if (!picture) {
    picture = await getFile(`ads/${file}`).catch(() => undefined);
    if (!picture) throw notFound("That picture");
    if (pictures.size >= 60) pictures.delete(pictures.keys().next().value!);
    pictures.set(file, picture);
  }
  res.set({ "content-type": picture.contentType, "cache-control": "public, max-age=31536000, immutable", "cross-origin-resource-policy": "cross-origin" });
  res.send(picture.body);
});

const idParam = z.object({ id: z.uuid() });

/** The ad's link, counted as a click on the way. */
adsRouter.get("/:id/go", validate("params", idParam), async (req, res) => {
  const { id } = parsed<{ id: string }>(req, "params");
  const ad = unwrap(await db.from("ads").select("link").eq("id", id).maybeSingle(), "That ad");
  void Promise.resolve(db.rpc("ad_count", { p_ad: id, p_views: 0, p_clicks: 1 })).then(({ error }) => error && logger.warn({ error }, "ad click not counted"));
  res.set("cache-control", "no-store").redirect(302, ad.link);
});

const views = rateLimit({ windowMs: 10 * 60 * 1000, limit: 300, standardHeaders: "draft-8", legacyHeaders: false });
const viewsBody = z.object({ ids: z.array(z.uuid()).min(1).max(6) });

/** Ads a reader saw (the site reports each once a visit, when it came into view). */
adsRouter.post("/views", views, validate("body", viewsBody), async (req, res) => {
  const { ids } = req.body as z.infer<typeof viewsBody>;
  const known = unwrap(await db.from("ads").select("id").in("id", [...new Set(ids)]));
  await Promise.all(known.map((a) => db.rpc("ad_count", { p_ad: a.id, p_views: 1, p_clicks: 0 })));
  res.status(204).end();
});
