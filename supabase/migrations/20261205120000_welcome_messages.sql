-- A "welcome" email to every new carpentry and supplier, sent only after the
-- operator approves it in /admin/welcome (owner, 2026-12-05).
--
-- This is not the technical mail a carpentry gets at signup (confirm the
-- address, the personal link): that one still goes out at once. This is the
-- second, friendlier message, written once as a template and approved per
-- recipient, so the operator sees who got it and who did not.
--
--   welcome_templates  the operator's text, one row per side. No row means the
--                      default text in lib/welcome-rules.ts.
--   welcome_messages   one row per recipient, created the first time the
--                      operator edits, sends or skips theirs. A carpentry or an
--                      approved supplier with no row is "waiting". subject/body
--                      are null unless the operator edited this one message.
--                      outbox_id points at the mail, whose status (sent,
--                      delivered, bounced, failed) and opened_at are the
--                      tracking. One row per recipient, so nobody is welcomed
--                      twice.
--   email_outbox.opened_at  first open reported by Resend (email.opened), when
--                      open tracking is on for the domain. Approximate: some
--                      clients open every mail, others block the pixel.
--
-- Additive only. RLS on, no policy: server only, like email_outbox.

alter table public.email_outbox add column if not exists opened_at timestamptz;

create table if not exists public.welcome_templates (
  side        text primary key check (side in ('carpenter', 'supplier')),
  subject     text not null,
  body        text not null,
  updated_at  timestamptz not null default now()
);

alter table public.welcome_templates enable row level security;

create table if not exists public.welcome_messages (
  id            uuid primary key default gen_random_uuid(),
  side          text not null check (side in ('carpenter', 'supplier')),
  carpenter_id  uuid references public.carpenters(id) on delete cascade,
  supplier_id   uuid references public.suppliers(id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending', 'sent', 'skipped')),
  subject       text,
  body          text,
  to_email      text,
  outbox_id     uuid references public.email_outbox(id) on delete set null,
  created_at    timestamptz not null default now(),
  decided_at    timestamptz,
  check (
    (side = 'carpenter' and carpenter_id is not null and supplier_id is null) or
    (side = 'supplier' and supplier_id is not null and carpenter_id is null)
  )
);

create unique index if not exists welcome_messages_carpenter_idx on public.welcome_messages (carpenter_id)
  where carpenter_id is not null;
create unique index if not exists welcome_messages_supplier_idx on public.welcome_messages (supplier_id)
  where supplier_id is not null;

alter table public.welcome_messages enable row level security;
