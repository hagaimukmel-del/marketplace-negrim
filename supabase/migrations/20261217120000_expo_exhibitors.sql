-- Suppliers who register for the exhibition only (owner, 2026-12-17).
--
-- A company can sign up at /expo/exhibit without joining the marketplace: it
-- becomes an ordinary supplier row, pending the operator's approval, hidden
-- from the site, and marked expo_only. Once approved it signs in like any
-- supplier and lands on the stand editor, where it uploads its logo, "about",
-- images, video and catalogues. The rest of the console (orders, products,
-- price lists, promotion) is not shown to it.
--
-- 1. suppliers.expo_only: joined for the exhibition only. The console reads it
--    to show the exhibition-only screens; the catalogue keeps filtering on
--    hidden_from_site, which the sign-up also sets. To turn such a supplier
--    into a full one the operator clears both. Default false keeps every
--    existing supplier as it is.
--
-- 2. Stand files are kept 6 months after the edition closes, then deleted
--    (owner, 2026-12-17). expo_stands.purge_warned_at: the supplier was mailed
--    a week before; media_purged_at: the images, videos and catalogues were
--    removed from storage and expo_media. The stand row, its items and the
--    counts stay, so reports on past editions still add up.
--
-- 3. admin_mailings.audience gains the three groups of the exhibition survey's
--    supplier respondents (yes / maybe / no), for "שלח הודעה לקבוצה" on
--    /admin/expo-survey. Only respondents who ticked consent and left an email
--    are mailed; lib/admin-mail.ts enforces it.
--
-- Depends on 20261207120000_expo_foundations (expo_stands) and
-- 20261205140000_admin_mailings. Additive only.

-- 1 --------------------------------------------------------------------------
alter table public.suppliers
  add column if not exists expo_only boolean not null default false;

-- 2 --------------------------------------------------------------------------
alter table public.expo_stands
  add column if not exists purge_warned_at timestamptz,
  add column if not exists media_purged_at timestamptz;

-- 3 --------------------------------------------------------------------------
alter table public.admin_mailings
  drop constraint if exists admin_mailings_audience_check;

alter table public.admin_mailings
  add constraint admin_mailings_audience_check
  check (audience in (
    'suppliers', 'carpenters', 'carpenters_all',
    'expo_survey_yes', 'expo_survey_maybe', 'expo_survey_no'
  ));
