-- History and per-recipient tracking for "שליחת מייל לכולם" on
-- /admin/communication (owner, 2026-12-05).
--
--   admin_mailings          one row per mailing the operator sent: who it went
--                           to (audience), the subject and text as written,
--                           whether it was advertising, and how many it reached.
--   email_outbox.mailing_id the mailing a mail belongs to. Its status and
--                           opened_at are the per-recipient tracking, and
--                           "send again to the failed ones" resets the failed
--                           rows of one mailing.
--
-- Audiences: 'suppliers' (approved), 'carpenters' (agreed to offers, always
-- advertising under section 30A) and 'carpenters_all' (every active carpentry,
-- a service message only, never advertising).
--
-- Additive only. RLS on, no policy: server only, like email_outbox.

create table if not exists public.admin_mailings (
  id          uuid primary key default gen_random_uuid(),
  audience    text not null check (audience in ('suppliers', 'carpenters', 'carpenters_all')),
  subject     text not null,
  body        text not null,
  marketing   boolean not null default false,
  recipients  integer not null default 0,
  created_at  timestamptz not null default now()
);

alter table public.admin_mailings enable row level security;

alter table public.email_outbox add column if not exists mailing_id uuid references public.admin_mailings(id) on delete set null;

create index if not exists email_outbox_mailing_idx on public.email_outbox (mailing_id)
  where mailing_id is not null;
