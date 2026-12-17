-- The stand page of the exhibition, and numbered halls.
--
-- Owner, 2026-12-09 and 2026-12-13: halls are numbered, not by product
-- category; every company knows its own booth and shows there whatever it
-- wants; up to 10 PDF catalogues a stand; saving a stand is private.
--
-- 1. expo_stands.hall (a category key) becomes hall_no. A stand gets its hall
--    and booth from expo_assign_booth() when it first becomes ready, and keeps
--    them. The operator can move it in /admin/expo. Halls hold 12 booths
--    (EXPO_BOOTHS_PER_HALL in src/lib/expo.ts; change both together).
--    tagline: one line under the company's name. hero_media_id: the gallery
--    image at the top of the stand; without one the page picks an image itself.
-- 2. expo_media.title: what a catalogue is called on the stand.
-- 3. Catalogues: at most 10 a stand (was 5), by the same trigger.
-- 4. expo_saves: what a carpentry saved "לביקור". Private: no supplier screen
--    or report may read a name from it, only counts.
--
-- No stand exists on either database when this runs (checked on staging
-- 2026-12-13; the exhibition tables are not on production yet), so dropping
-- `hall` loses nothing.
--
-- RLS on, no policy: server only, like the other expo tables.

-- 1 --------------------------------------------------------------------------
alter table public.expo_stands drop column if exists hall;
alter table public.expo_stands
  add column if not exists hall_no       integer check (hall_no > 0),
  add column if not exists tagline       text check (tagline is null or char_length(tagline) <= 90),
  add column if not exists hero_media_id uuid references public.expo_media (id) on delete set null;

create unique index if not exists expo_stands_booth_uidx
  on public.expo_stands (edition_id, hall_no, booth_no);

create or replace function public.expo_assign_booth(p_stand_id uuid, p_per_hall integer default 12)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_edition uuid;
  v_slot    integer;
begin
  select edition_id into v_edition from public.expo_stands where id = p_stand_id and booth_no is null;
  if v_edition is null then
    return; -- no such stand, or it already has its booth
  end if;
  -- One at a time per edition, so two stands never get the same booth.
  perform pg_advisory_xact_lock(hashtext('expo_booth:' || v_edition::text));
  -- The first free place, counting 0, 1, 2... through the halls in order.
  select min(s.n) into v_slot
    from generate_series(0, (select count(*)::integer from public.expo_stands where edition_id = v_edition)) as s(n)
   where not exists (
     select 1 from public.expo_stands t
      where t.edition_id = v_edition
        and t.hall_no = s.n / p_per_hall + 1
        and t.booth_no = s.n % p_per_hall + 1
   );
  update public.expo_stands
     set hall_no = v_slot / p_per_hall + 1,
         booth_no = v_slot % p_per_hall + 1
   where id = p_stand_id and booth_no is null;
end;
$$;
revoke all on function public.expo_assign_booth(uuid, integer) from public, anon, authenticated;
grant execute on function public.expo_assign_booth(uuid, integer) to service_role;

-- 2 --------------------------------------------------------------------------
alter table public.expo_media
  add column if not exists title text check (title is null or char_length(title) <= 120);

-- 3 --------------------------------------------------------------------------
create or replace function public.expo_media_image_cap()
returns trigger
language plpgsql
as $$
begin
  if new.kind in ('image', 'catalog') then
    perform pg_advisory_xact_lock(hashtext(new.edition_id::text || new.supplier_id::text));
    if new.kind = 'image' and (select count(*) from public.expo_media
         where edition_id = new.edition_id and supplier_id = new.supplier_id and kind = 'image') >= 50 then
      raise exception 'expo_media: at most 50 images per stand' using errcode = 'check_violation';
    end if;
    if new.kind = 'catalog' and (select count(*) from public.expo_media
         where edition_id = new.edition_id and supplier_id = new.supplier_id and kind = 'catalog') >= 10 then
      raise exception 'expo_media: at most 10 catalogs per stand' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

-- 4 --------------------------------------------------------------------------
create table if not exists public.expo_saves (
  id           uuid primary key default gen_random_uuid(),
  carpenter_id uuid not null references public.carpenters (id) on delete cascade,
  stand_id     uuid not null references public.expo_stands (id) on delete cascade,
  item_id      uuid references public.expo_items (id) on delete cascade,
  created_at   timestamptz not null default now()
);
-- A null item is the stand itself.
create unique index if not exists expo_saves_stand_uidx on public.expo_saves (carpenter_id, stand_id) where item_id is null;
create unique index if not exists expo_saves_item_uidx  on public.expo_saves (carpenter_id, item_id) where item_id is not null;
create index if not exists expo_saves_stand_idx on public.expo_saves (stand_id);
alter table public.expo_saves enable row level security;
