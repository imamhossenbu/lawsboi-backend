import type { Request } from "express";
import { env } from "../config/env.js";
import { fromSite } from "../middleware/site-only.js";

/** Only a request that carries a configured site key may name the viewer's address. fromSite alone is not enough: it lets
 * everything through while SITE_KEY is unset (local development), and an open X-Viewer-IP would hand out campus licences. */
const keyedSite = (req: Request) => !!env.SITE_KEY && fromSite(req);

/** "::ffff:203.0.113.7" (an IPv4 client on a dual-stack socket) is 203.0.113.7: the org ranges are written in IPv4. */
export const plainIp = (ip: string) => ip.replace(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i, "$1");

/** The reader's address: the one the site's server forwards in X-Viewer-IP (only believed with the site key), else the socket's.
 * `site` is injectable so the spoofing case can be tested (fromSite is always true under test). */
export function viewerIp(req: Request, site: (r: Request) => boolean = keyedSite): string | null {
  const sent = req.headers["x-viewer-ip"];
  if (typeof sent === "string" && /^[0-9a-f:.]{3,45}$/i.test(sent) && site(req)) return plainIp(sent);
  return req.ip ? plainIp(req.ip) : null;
}
