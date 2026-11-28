import type { Request } from "express";
import { fromSite } from "../middleware/site-only.js";

/** The reader's address: the one the site's server forwards in X-Viewer-IP (only believed with the site key), else the socket's.
 * `site` is injectable so the spoofing case can be tested (fromSite is always true under test). */
export function viewerIp(req: Request, site: (r: Request) => boolean = fromSite): string | null {
  const sent = req.headers["x-viewer-ip"];
  if (typeof sent === "string" && /^[0-9a-f:.]{3,45}$/i.test(sent) && site(req)) return sent;
  return req.ip ?? null;
}
