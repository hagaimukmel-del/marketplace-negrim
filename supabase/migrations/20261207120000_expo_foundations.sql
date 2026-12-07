-- Foundations for תערוכת הנגרות של Nagarim.B2B (work plan 2026-12-06, first
-- edition 26-28.1.2027). Week 1 of the build: the tables, no screens yet. The
-- whole exhibition sits behind EXPO_ENABLED, so nothing here is visible until
-- the operator turns it on.
--
-- 1. suppliers.hidden_from_site: a supplier may take part in the exhibition
--    while staying out of the site itself (catalogue, search, agent, supplier
--    list). lib/app/catalog-server.ts loadProducts() and lib/offer.ts filter on
--    it, so this migration must reach production BEFORE that code is deployed.
--    suppliers.kind: 'service' is a supplier whose stand shows items without a
--    price list (software, architecture and design). Default 'goods' keeps
--    every existing supplier as it is.
--
-- 2. expo_editions: one row per edition (dates, theme, deadlines). Created by
--    the operator, never seeded here (migrations also run on production).
--
-- 3. expo_registrations: a registered carpentry says "אני מגיע" for an
--    edition and answers three questions. Feeds reminders, "מומלץ לך", the
--    info desk and the supplier's daily report. One row per carpentry per
--    edition.
--
-- 4. expo_stands: a supplier's stand in one edition: hall, booth number, the
--    exhibition offer, one link of the supplier's choosing, opt-out. A stand
--    is shown only once ready_at is set (logo, about, at least one item).
--
-- 5. expo_items: what a stand shows as "חדש לתערוכה". Either a product from
--    the supplier's catalogue (product_id) or, for a service supplier, a free
--    item (title_he). No price column on purpose: the exhibition shows none.
--
-- 6. expo_media: images and short videos. Limits (owner, 2026-12-07, free
--    during the pilot): a video at most 10 seconds, at most 50 images per
--    stand per edition. The image cap is a trigger so no client can go past
--    it; the numbers also live in lib/expo.ts for the screens.
--
-- 7. expo_events: every entry and action in the exhibition, the one source for
--    /admin/expo, the supplier's tab and the daily report at 19:00.
--
-- 8. Storage bucket expo-media: public read like product images, 15MB a file,
--    images and mp4/mov/webm only. Uploads go straight to storage with a
--    signed URL, never through the Vercel function body.
--
-- 9. site_switches: on/off switches the operator flips in /admin without a
--    redeploy. 'expo_door' shows the exhibition's door in the carpenters'
--    menu and opens /app/expo (owner, 2026-12-07: only while an edition runs).
--    Off by default.
--
-- RLS on every new table with no policy: server only, through the service
-- role, like orders and suppliers.

-- 1 --------------------------------------------------------------------------
alter table public.suppliers
  add column if not exists hidden_from_site boolean not null default false,
  add column if not exists kind             text    not null default 'goods';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'suppliers_kind_check') then
    alter table public.suppliers
      add constraint suppliers_kind_check check (kind in ('goods', 'service'));
  end if;
end $$;

-- 2 --------------------------------------------------------------------------
create table if not exists public.expo_editions (
  id                       uuid primary key default gen_random_uuid(),
  number                   integer     not null unique check (number > 0),
  title                    text        not null default 'תערוכת הנגרות של Nagarim.B2B',
  theme                    text,
  opens_at                 timestamptz not null,
  closes_at                timestamptz not null,
  announce_at              timestamptz,
  supplier_signup_deadline date,
  stand_content_deadline   date,
  created_at               timestamptz not null default now(),
  check (closes_at > opens_at)
);
alter table public.expo_editions enable row level security;

-- 3 --------------------------------------------------------------------------
create table if not exists public.expo_registrations (
  id            uuid primary key default gen_random_uuid(),
  edition_id    uuid not null references public.expo_editions (id) on delete cascade,
  carpenter_id  uuid not null references public.carpenters (id) on delete cascade,
  business_type text not null default 'carpentry'
                check (business_type in ('carpentry', 'factory', 'designer')),
  makes         text[] not null default '{}',
  machines      text[] not null default '{}',
  looking_for   text[] not null default '{}',
  source        text,
  created_at    timestamptz not null default now(),
  unique (edition_id, carpenter_id)
);
create index if not exists expo_registrations_edition_idx on public.expo_registrations (edition_id, created_at);
alter table public.expo_registrations enable row level security;

-- 4 --------------------------------------------------------------------------
create table if not exists public.expo_stands (
  id           uuid primary key default gen_random_uuid(),
  edition_id   uuid not null references public.expo_editions (id) on delete cascade,
  supplier_id  uuid not null references public.suppliers (id) on delete cascade,
  hall         text not null
               check (hall in ('boards', 'hardware', 'adhesives', 'software', 'design', 'machines')),
  booth_no     integer check (booth_no > 0),
  offer_text   text check (offer_text is null or char_length(offer_text) <= 160),
  external_url text check (external_url is null or external_url ~ '^https://'),
  opted_out    boolean not null default false,
  ready_at     timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (edition_id, supplier_id),
  unique (edition_id, hall, booth_no)
);
alter table public.expo_stands enable row level security;

-- 5 --------------------------------------------------------------------------
create table if not exists public.expo_items (
  id          uuid primary key default gen_random_uuid(),
  edition_id  uuid not null references public.expo_editions (id) on delete cascade,
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  product_id  uuid references public.products (id) on delete cascade,
  title_he    text check (title_he is null or char_length(title_he) <= 120),
  what_new    text check (what_new is null or char_length(what_new) <= 160),
  explainer   text check (explainer is null or char_length(explainer) <= 1200),
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  check (product_id is not null or title_he is not null)
);
create unique index if not exists expo_items_product_uidx
  on public.expo_items (edition_id, supplier_id, product_id) where product_id is not null;
create index if not exists expo_items_stand_idx on public.expo_items (edition_id, supplier_id, sort_order);
alter table public.expo_items enable row level security;

-- 6 --------------------------------------------------------------------------
create table if not exists public.expo_media (
  id               uuid primary key default gen_random_uuid(),
  edition_id       uuid not null references public.expo_editions (id) on delete cascade,
  supplier_id      uuid not null references public.suppliers (id) on delete cascade,
  item_id          uuid references public.expo_items (id) on delete cascade,
  kind             text not null check (kind in ('image', 'video')),
  storage_path     text not null unique,
  bytes            integer not null check (bytes > 0 and bytes <= 15728640),
  duration_seconds numeric(5, 2),
  sort_order       integer not null default 0,
  created_at       timestamptz not null default now(),
  check (kind <> 'video' or (duration_seconds is not null and duration_seconds > 0 and duration_seconds <= 10))
);
create index if not exists expo_media_stand_idx on public.expo_media (edition_id, supplier_id, kind);
-- One video per item.
create unique index if not exists expo_media_one_video_uidx
  on public.expo_media (item_id) where kind = 'video';
alter table public.expo_media enable row level security;

create or replace function public.expo_media_image_cap()
returns trigger
language plpgsql
as $$
begin
  if new.kind = 'image' then
    -- Serialise inserts for one stand so two parallel uploads cannot both pass.
    perform pg_advisory_xact_lock(hashtext(new.edition_id::text || new.supplier_id::text));
    if (select count(*) from public.expo_media
         where edition_id = new.edition_id and supplier_id = new.supplier_id and kind = 'image') >= 50 then
      raise exception 'expo_media: at most 50 images per stand' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists expo_media_image_cap on public.expo_media;
create trigger expo_media_image_cap
  before insert on public.expo_media
  for each row execute function public.expo_media_image_cap();

-- 7 --------------------------------------------------------------------------
create table if not exists public.expo_events (
  id           bigint generated always as identity primary key,
  edition_id   uuid not null references public.expo_editions (id) on delete cascade,
  carpenter_id uuid references public.carpenters (id) on delete set null,
  supplier_id  uuid references public.suppliers (id) on delete set null,
  item_id      uuid references public.expo_items (id) on delete set null,
  product_id   uuid references public.products (id) on delete set null,
  kind         text not null check (kind in (
                 'enter', 'hall_view', 'stand_view', 'item_view', 'video_play',
                 'email_me', 'quote_request', 'whatsapp', 'call', 'message',
                 'save', 'external_link', 'site_link', 'desk_question', 'stage_play', 'feedback'
               )),
  meta         jsonb not null default '{}',
  created_at   timestamptz not null default now()
);
create index if not exists expo_events_edition_idx  on public.expo_events (edition_id, created_at);
create index if not exists expo_events_supplier_idx on public.expo_events (supplier_id, edition_id, created_at)
  where supplier_id is not null;
alter table public.expo_events enable row level security;

-- 8 --------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'expo-media', 'expo-media', true, 15728640,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm']
)
on conflict (id) do nothing;

-- 9 --------------------------------------------------------------------------
create table if not exists public.site_switches (
  key        text primary key,
  is_on      boolean     not null default false,
  updated_at timestamptz not null default now()
);
alter table public.site_switches enable row level security;

insert into public.site_switches (key, is_on) values ('expo_door', false)
on conflict (key) do nothing;
