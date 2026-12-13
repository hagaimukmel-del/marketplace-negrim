-- Demand check for the carpentry exhibition (owner, 2026-12-09).
--
-- Before the exhibition module is built (it stays frozen on its own branch,
-- with its own expo_* tables), three public pages under /expo ask suppliers
-- and carpenters whether they would take part. These tables hold the answers.
-- Nothing here touches carpenters, suppliers, orders or the exhibition tables:
-- a response never becomes a user, and dropping all three tables removes the
-- experiment without a trace elsewhere.
--
-- expo_survey_responses: one row per anonymous visitor per audience. A second
--   vote by the same visitor (landing page, then the explanation page)
--   updates the row instead of adding one. Contact details are optional and
--   are only for the operator; consent is stored with its time and wording
--   version. status is the operator's follow-up, never set by the visitor:
--   a "yes" is interest, and only 'committed' (set after a call) counts as
--   a supplier who agreed in principle.
-- expo_survey_events: measurement events, no names, phones or emails. ip_hash
--   is a salted one-way hash, kept only to count requests for rate limiting.
-- expo_survey_targets: the four goals of the 14-day test, editable in /admin.
--
-- All server-only: RLS on, no policy, reached through the service role like
-- orders. The public key can neither read nor write them.
--
-- Additive only. The app treats missing tables as "not set up yet", so the
-- code can ship (behind EXPO_SURVEY_OPEN) before this reaches production.

create table if not exists public.expo_survey_responses (
  id              uuid primary key default gen_random_uuid(),
  visitor_id      uuid not null,
  audience        text not null check (audience in ('supplier', 'carpenter')),
  answer          text not null check (answer in ('yes', 'maybe', 'no')),
  interests       text[] not null default '{}',
  reasons         text[] not null default '{}',
  reason_other    text check (char_length(reason_other) <= 300),
  field           text check (char_length(field) <= 80),
  wants_to_show   text check (char_length(wants_to_show) <= 600),
  contact_name    text check (char_length(contact_name) <= 80),
  business_name   text check (char_length(business_name) <= 120),
  phone           text check (char_length(phone) <= 20),
  email           text check (char_length(email) <= 160),
  notes           text check (char_length(notes) <= 600),
  wants_updates   boolean not null default false,
  consent_at      timestamptz,
  consent_version text check (char_length(consent_version) <= 40),
  utm_source      text check (char_length(utm_source) <= 60),
  utm_medium      text check (char_length(utm_medium) <= 60),
  utm_campaign    text check (char_length(utm_campaign) <= 60),
  utm_content     text check (char_length(utm_content) <= 60),
  landing_page    text check (landing_page in ('landing', 'about')),
  saw_about       boolean not null default false,
  is_test         boolean not null default false,
  status          text not null default 'new'
                  check (status in ('new', 'not_contacted', 'contacted', 'interested', 'committed', 'not_relevant', 'no_answer')),
  admin_note      text check (char_length(admin_note) <= 1000),
  ip_hash         text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (visitor_id, audience)
);

create index if not exists expo_survey_responses_created_idx on public.expo_survey_responses (created_at desc);
create index if not exists expo_survey_responses_ip_idx on public.expo_survey_responses (ip_hash, updated_at);

alter table public.expo_survey_responses enable row level security;

create table if not exists public.expo_survey_events (
  id           bigint generated always as identity primary key,
  visitor_id   uuid not null,
  audience     text check (audience in ('supplier', 'carpenter')),
  event        text not null check (event in (
                 'expo_landing_view', 'expo_about_view', 'expo_audience_selected',
                 'expo_vote_submitted', 'expo_vote_updated', 'expo_interest_selected',
                 'expo_contact_form_opened', 'expo_contact_submitted', 'expo_contact_consent_given',
                 'expo_faq_opened', 'expo_main_site_clicked')),
  page         text check (page in ('landing', 'about')),
  answer       text check (answer in ('yes', 'maybe', 'no')),
  detail       text check (char_length(detail) <= 60),
  utm_source   text check (char_length(utm_source) <= 60),
  utm_medium   text check (char_length(utm_medium) <= 60),
  utm_campaign text check (char_length(utm_campaign) <= 60),
  utm_content  text check (char_length(utm_content) <= 60),
  is_test      boolean not null default false,
  ip_hash      text,
  created_at   timestamptz not null default now()
);

create index if not exists expo_survey_events_visitor_idx on public.expo_survey_events (visitor_id, event);
create index if not exists expo_survey_events_ip_idx on public.expo_survey_events (ip_hash, created_at);
create index if not exists expo_survey_events_created_idx on public.expo_survey_events (created_at desc);

alter table public.expo_survey_events enable row level security;

create table if not exists public.expo_survey_targets (
  key        text primary key check (key in ('suppliers_interested', 'suppliers_committed', 'carpenters_yes', 'carpenters_contact')),
  target     integer not null check (target >= 0 and target <= 100000),
  updated_at timestamptz not null default now()
);

alter table public.expo_survey_targets enable row level security;

-- The owner's starting goals (spec §17). Experiment goals, not market data.
insert into public.expo_survey_targets (key, target) values
  ('suppliers_interested', 10),
  ('suppliers_committed', 6),
  ('carpenters_yes', 50),
  ('carpenters_contact', 30)
on conflict (key) do nothing;
