-- Exhibition media: videos up to 60 seconds, and PDF catalogues on a stand.
--
-- Owner, 2026-12-09: "מאשר ל-60 וקטלוגים זה חשוב". 10 seconds was too short
-- for a professional demonstration, and suppliers need to hand out a catalogue.
--
-- Changes to expo_media (from 20261207120000_expo_foundations):
--   kind      adds 'catalog' (a PDF, on the stand or on one item)
--   video     duration up to 60 seconds (was 10); the check allows 60.5 because a phone's
--             60-second clip reads as a few hundredths over, and the app's own check is the strict one
--   bytes     images still up to 15MB; videos and catalogues up to 50MB, which is
--             also the storage bucket's per-file limit (Supabase's default ceiling)
--   catalogs  at most 5 per stand, enforced by the same trigger as the 50-image cap
-- expo_events adds 'catalog_view', so the supplier's report can count catalogue opens.
-- Bucket expo-media accepts application/pdf.
--
-- The limits match src/lib/expo.ts (EXPO_LIMITS); change both together.
-- Nothing reads or writes these tables yet, and they are not on production yet.

alter table public.expo_media drop constraint if exists expo_media_kind_check;
alter table public.expo_media
  add constraint expo_media_kind_check check (kind in ('image', 'video', 'catalog'));

alter table public.expo_media drop constraint if exists expo_media_check;
alter table public.expo_media drop constraint if exists expo_media_video_length_check;
alter table public.expo_media
  add constraint expo_media_video_length_check check (
    kind <> 'video' or (duration_seconds is not null and duration_seconds > 0 and duration_seconds <= 60.5)
  );

alter table public.expo_media drop constraint if exists expo_media_bytes_check;
alter table public.expo_media
  add constraint expo_media_bytes_check check (
    bytes > 0 and bytes <= case when kind = 'image' then 15728640 else 52428800 end
  );

-- One trigger keeps both per-stand caps: 50 images and 5 catalogues.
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
         where edition_id = new.edition_id and supplier_id = new.supplier_id and kind = 'catalog') >= 5 then
      raise exception 'expo_media: at most 5 catalogs per stand' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

alter table public.expo_events drop constraint if exists expo_events_kind_check;
alter table public.expo_events
  add constraint expo_events_kind_check check (kind in (
    'enter', 'hall_view', 'stand_view', 'item_view', 'video_play', 'catalog_view',
    'email_me', 'quote_request', 'whatsapp', 'call', 'message',
    'save', 'external_link', 'site_link', 'desk_question', 'stage_play', 'feedback'
  ));

update storage.buckets
   set file_size_limit = 52428800,
       allowed_mime_types = array[
         'image/jpeg', 'image/png', 'image/webp',
         'video/mp4', 'video/quicktime', 'video/webm',
         'application/pdf'
       ]
 where id = 'expo-media';
