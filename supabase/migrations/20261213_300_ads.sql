-- Ads on the news story pages. Each of the three places (in the story, at its end, the side rail) shows a sponsor's
-- ad, a Google AdSense unit or Lawsboi's own promotion, as site_settings 'ads' says; paid plans never see any.

create table public.ads (
  id uuid primary key default gen_random_uuid(),
  -- The team's name for it ("Rahman & Co, December")
  name text not null,
  place text not null check (place in ('news_inline', 'news_end', 'news_rail')),
  -- The picture in storage (ads/<uuid>.<ext>), served by GET /content/ads/image/<file>
  image_key text not null,
  link text not null,
  alt text not null default '',
  lang text not null default 'all' check (lang in ('all', 'en', 'bn')),
  starts_on date,
  ends_on date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ads_place_idx on public.ads (place) where active;
create trigger ads_updated_at before update on public.ads for each row execute function public.set_updated_at();
alter table public.ads enable row level security;

-- Views and clicks per ad per day (Dhaka time), for the team's report and the sponsor's
create table public.ad_daily (
  ad_id uuid not null references public.ads (id) on delete cascade,
  day date not null,
  views integer not null default 0,
  clicks integer not null default 0,
  primary key (ad_id, day)
);
alter table public.ad_daily enable row level security;

create or replace function public.ad_count(p_ad uuid, p_views integer, p_clicks integer) returns void language sql as $$
  insert into public.ad_daily (ad_id, day, views, clicks)
  values (p_ad, (now() at time zone 'Asia/Dhaka')::date, p_views, p_clicks)
  on conflict (ad_id, day) do update set views = public.ad_daily.views + excluded.views, clicks = public.ad_daily.clicks + excluded.clicks;
$$;

insert into public.site_settings (key, value) values
  ('ads', '{"places":{"news_inline":"house","news_end":"house","news_rail":"house"},"adsense":{"client":"","slots":{"news_inline":"","news_end":"","news_rail":""}},"adsTxt":""}'::jsonb)
on conflict (key) do nothing;
