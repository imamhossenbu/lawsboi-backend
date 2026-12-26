# Ads

Ads show on the reader site's news story and legal guide pages, in three places (named for news, shared by both; in a
guide the first comes before the third heading): `news_inline` (after the story's second paragraph),
`news_end` (after the source link) and `news_rail` (the side column on wide screens). Paid plans never see ads; the
reader site decides that. Each place shows what `site_settings` key `ads` says:

| Mode | Shows |
| --- | --- |
| `sponsor` | a running sponsor ad for that place (one at random when several), else Lawsboi's own promotion |
| `adsense` | the AdSense unit (`adsense.client` + that place's slot), else Lawsboi's own promotion |
| `house` | Lawsboi's own promotion (the plans) |
| `off` | nothing |

An ad runs while `active` and today (Dhaka) is between `starts_on` and `ends_on` (either may be empty).

## Public

| Route | |
| --- | --- |
| `GET /ads` | `{ places: { <place>: { mode, ads: [{ id, image, link, alt, lang }], adsenseSlot } }, adsenseClient, adsTxt }` — `image` and `link` are paths on this API |
| `GET /ads/image/:file` | the picture (cached for a year: a new picture gets a new name) |
| `GET /ads/:id/go` | counts a click, then 302 to the sponsor's link |
| `POST /ads/views` | `{ ids: uuid[] }` (≤ 6): ads a reader saw; 204 |

## Admin (`ads.view`; changes need `ads.manage`)

| Route | |
| --- | --- |
| `GET /admin/ads` | `{ ads: [{ …, running, total: { views, clicks }, last30 }], settings, today }` |
| `POST /admin/ads/image` | multipart `image` (PNG, JPEG, WebP or GIF, ≤ 2 MB) → `{ imageKey, image }` |
| `POST /admin/ads`, `PATCH /admin/ads/:id` | `{ name, place, imageKey, link, alt, lang: all\|en\|bn, startsOn, endsOn, active }` |
| `DELETE /admin/ads/:id` | removes the ad, its picture and its counts |
| `GET /admin/ads/:id/daily` | the last 30 days, day by day |
| `PUT /admin/ads/settings` | `{ places, adsense: { client, slots }, adsTxt }` |

Every change goes to the audit log (`ad.create`, `ad.edit`, `ad.delete`, `settings.ads`) and expires the reader
site's `ads` cache tag.
