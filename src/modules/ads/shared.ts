import { z } from "zod";
import { db } from "../../lib/supabase.js";

// Ads on the news story pages: the three places, what each one shows, and the ads the team uploads for sponsors.

export const AD_PLACES = ["news_inline", "news_end", "news_rail"] as const;
export type AdPlace = (typeof AD_PLACES)[number];

/** What a place shows: a sponsor's ad (Lawsboi's own promotion while none is running), a Google AdSense unit,
 * Lawsboi's own promotion, or nothing. */
export const AD_MODES = ["sponsor", "adsense", "house", "off"] as const;
export type AdMode = (typeof AD_MODES)[number];

const mode = z.enum(AD_MODES);
const slot = z.string().trim().regex(/^\d{0,20}$/, "An ad unit id is digits only.");

export const adSettingsSchema = z.object({
  places: z.object({ news_inline: mode, news_end: mode, news_rail: mode }),
  adsense: z.object({
    // "ca-pub-1234567890123456", or empty until AdSense approves the site
    client: z.string().trim().regex(/^(ca-pub-\d{10,20})?$/, "An AdSense publisher id looks like ca-pub-1234567890123456."),
    slots: z.object({ news_inline: slot, news_end: slot, news_rail: slot }),
  }),
  // The lines Google asks for at lawsboi.com/ads.txt
  adsTxt: z.string().max(4000),
});
export type AdSettings = z.infer<typeof adSettingsSchema>;

export const defaultAdSettings: AdSettings = {
  places: { news_inline: "house", news_end: "house", news_rail: "house" },
  adsense: { client: "", slots: { news_inline: "", news_end: "", news_rail: "" } },
  adsTxt: "",
};

export async function readAdSettings(): Promise<AdSettings> {
  const { data } = await db.from("site_settings").select("value").eq("key", "ads").maybeSingle();
  const parsed = adSettingsSchema.safeParse(data?.value);
  return parsed.success ? parsed.data : defaultAdSettings;
}

export interface AdRow {
  id: string;
  name: string;
  place: string;
  image_key: string;
  link: string;
  alt: string;
  lang: string;
  starts_on: string | null;
  ends_on: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

/** Where the reader site loads an ad's picture from (this API serves it). */
export const imagePath = (key: string) => `/ads/image/${key.replace(/^ads\//, "")}`;

/** Today in Dhaka, as the dates the team picks are. */
export const dhakaToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

/** Running today: switched on and inside its dates. */
export const isRunning = (a: Pick<AdRow, "active" | "starts_on" | "ends_on">, today = dhakaToday()) =>
  a.active && (!a.starts_on || a.starts_on <= today) && (!a.ends_on || a.ends_on >= today);
