# 7 · Admin console (`/admin`)
Verified: 2026-10-26

## Purpose
The operator's (owner's) back office: approve suppliers, manage the catalogue, watch orders and
carpenters, run campaigns and raffles, moderate the Metzion, read reports.

## Entry points
| Route | What |
|---|---|
| `/admin/login` → `/api/admin/login` | One shared passphrase (`ADMIN_PASSWORD` + `ADMIN_SECRET`), throttled (`admin_login_attempts`) |
| `/admin` | Dashboard |
| `/admin/exposure` | "חשיפה וחיפושים" (PR 4, 17.11): per supplier over 30 days, searches it appeared in, page views, product views (`product_view_days`, same migration), WhatsApp/call clicks, questions, quotes, orders (`lib/exposure.ts`); most searched words and searches with no results (`search_queries`, migration `20261117200000`, not applied yet); a monthly chart of all suppliers together |
| `/admin/promotions` | "מוצר השבוע" bookings: approve, reject with a note shown to the supplier, withdraw a coming week, results per week (T-024). Logged in `admin_actions` |
| `/admin/billing` | Supplier billing per month: subscription and "מוצר השבוע" owed, paid (allocated over the months a payment covers), balance, running arrears and paid ahead. The operator records payments (installments too) and sets a supplier's plan (amount, first/last month, a free period, 0 = exempt). Billing itself happens outside the site. `lib/billing-rules.ts`, tables `supplier_billing`, `supplier_payments` (migration 20261109140000) |
| `/admin/orders`, `/suppliers`, `/carpenters`, `/products`, `/categories` | Core management |
| `/admin/carpenters` → filter "נמחקו" | Deleted carpentries, kept 3 months: restore in one click, or "מחק סופית" now. `lib/carpenter-deletion.ts` (rules), `lib/carpenter-deletion-server.ts` |
| `/admin/campaigns`, `/api/admin/raffle` | Campaigns and raffle draws (area 9) |
| `/admin/metzion` | Listing moderation and reports |
| `/admin/communication` → `/api/admin/communication` | "בריאות תקשורת" (T-036 step 6): mail sent/arrived/failed this week, failed mail with resend, blocked addresses with unblock, orders and quotes waiting on a supplier with their reminder rung, unanswered carpenter messages, suppliers and carpentries that cannot be reached (no email, bouncing, no mobile). `lib/communication-health.ts` |
| `/admin/reports` | Reports |
| `/admin/view/carpenter`, `/admin/view/supplier` → `/api/admin/view-supplier/[id]` | See the real app as a given carpenter or supplier. The supplier entry token is never rendered; the route sets the session on the server |
| `/api/admin/email-test` | Send a test email |
| Operator email (`operatorEmail()` in `lib/email.ts`) | A new supplier application mails the operator at once (`/api/supplier-join`). Every Thursday 15:00 Israel time `/api/cron/weekly-report` mails the week's signups: carpentries and suppliers who registered themselves, ones the operator added, suppliers still pending, names. Two Thursday crons (12:00 and 13:00 UTC) cover DST; only the one at 15:00 Israel sends, claimed once in `reminder_log`. `lib/weekly-report*.ts`. "שלח דוח הרשמות שבועי עכשיו" on `/admin/reports` (`/api/admin/weekly-report`) sends it on demand. Address: `ADMIN_EMAIL`, else `EMAIL_REPLY_TO`, else `nagarim.b2b@gmail.com` |
| Mail from the admin (owner, 2026-11-09) | "שלח מייל" on every supplier row (`/admin/suppliers`) and carpentry row (`/admin/carpenters`) sends one hand-written message (subject + plain text in a branded wrapper). "שליחת מייל לכולם" on `/admin/communication` sends one message to every approved supplier, or to every carpentry that agreed to offers by mail and verified its address (the "מוצר השבוע" list). A carpentry mailing is always treated as advertising (§30A): subject starts "פרסומת:", footer names the sender and carries the signed unsubscribe link; a supplier mailing is operational unless the operator ticks "פרסומית". Count first, then send; the same message to the same list goes once a day (claimed in `reminder_log`). Sender is `EMAIL_FROM` (a Gmail address can't be a Resend sender); Reply-To is always `nagarim.b2b@gmail.com`. All through the outbox, logged in `admin_actions` (`email_sent`, `email_mailing`). `lib/admin-mail*.ts`, `lib/emails/admin-message.ts`, `/api/admin/mail` |
| Mailing upgrade (owner, 2026-12-05) | "שליחת מייל לכולם" now has three lists: approved suppliers, carpentries that agreed to offers (always advertising), and a **service message to every active carpentry** (`carpenters_all`: never advertising, needs a "this is a service message" tick, warns on offer words). "Continue" shows the count and the real mail in a preview; "שלח לי בדיקה" sends a `[בדיקה]` copy to nagarim.b2b@gmail.com. Sending runs 40 s in the request, then the open page continues in 50 s stretches with a progress bar; a closed page leaves the rest to the outbox. "הפצות אחרונות" lists each mailing (`admin_mailings`) with sent/delivered/opened≈/waiting/bounced/failed counts from `email_outbox.mailing_id`, a per-recipient list, and "שלח שוב לנכשלים" (resets failed rows; bounced stay). Migration `20261205140000_admin_mailings`; without it mailings still go out, just without history |
| `/admin/welcome` → `/api/admin/welcome` (owner, 2026-12-05) | "ברוכים הבאים": a friendly welcome mail, sent only after the operator approves it. Every active carpentry and approved supplier with an email and no decision is listed as waiting (computed, so new signups and earlier ones appear by themselves; menu badge counts them). Per person: preview, own text, approve and send, skip; bulk approve/skip with a confirm step; a "sent" tab with status per recipient (queued/sent/delivered/opened≈/bounced/failed) from the outbox and "send again" on failures; one editable template per side (`{עסק}` = business name; default text in `lib/welcome-rules.ts`). Informational only, so not advertising under §30A; the template tab warns against adding offers. One row per recipient in `welcome_messages` (unique), claimed before queuing. Not the technical signup mail (address confirmation), which still goes out at once, now through the outbox as `carpenter_signup`. "Opened" needs open tracking on in Resend (`email.opened` → `email_outbox.opened_at`). `lib/welcome*.ts`, migration `20261205120000_welcome_messages` |

## Code
`src/app/admin/(guarded)/**` (Server Components gate, client islands), `lib/admin-auth.ts`,
`lib/admin-scope.ts` (what the operator may change per supplier), `lib/login-throttle.ts`, `SyncButton.tsx`.

## Data
Everything, through the service role. `admin_actions` (migration `20261008120000`) logs what the
operator did inside a self-run supplier's account.

## Rules & invariants
- The gate is checked in the guarded layout **and** again in every admin route handler.
- Fails closed when `ADMIN_PASSWORD` / `ADMIN_SECRET` are missing.
- **Self-run vs operator-managed supplier** (owner, 2026-10-08): `suppliers.source = 'self'` (signed
  up via `/supplier/join`) runs his own account; `seed` / `admin` are run by the operator.
  For a self-run supplier the operator can look but not change: every supplier write route,
  the price import (apply/undo), admin product/offer create/delete/edit and order confirm/status
  refuse with 403 (`refuseAdminWriteFor`, `refusedForSelfRun`). Allowed and logged in
  `admin_actions`: hiding/showing an offer, merging duplicate products, opening the console
  (`open_supplier_console`), revealing an order's lines for support (`reveal_order_lines`).
- `/admin/suppliers` shows each supplier's message thread count and how many wait for its answer;
  message content is never shown to the admin. The same list marks a quote-only supplier and
  counts its quote requests and unanswered ones, never the quoted price (T-023). A self-run
  quote-only supplier's prices are not sent to `/admin/products` and stay out of the report
  averages.
- A self-run supplier's order lines are not sent to `/admin/orders` until the operator clicks
  "הצג שורות לתמיכה", and his entry token is never sent to the admin pages; the operator can
  mail it to the address on file instead.

- **Deleting a carpentry is recoverable** (owner, 2026-10-26; migration `20261026100000_carpenter_soft_delete`).
  "מחק" sets `deleted_at`, `deleted_by`, keeps the old `is_active` in `active_before_delete`
  and sets `is_active = false` (a DB check refuses a deleted row that is active), so every
  existing gate already keeps them out: link, login code, Google, `/join`, prices, orders,
  Metzion, work board. Nothing else is touched. Suppliers stop seeing them: pending orders
  (also refused on the email confirm link), quote requests, agent questions, message threads,
  reminders and the morning summary. Orders the supplier already handled stay in its console
  as its own record. A deleted carpentry cannot be unblocked, only restored, and restoring
  brings back the old blocked/active state. The daily cron (`/api/cron/outbox`) removes rows
  deleted more than 3 calendar months ago; that cascades like the old hard delete, past
  orders keep their snapshot with `carpenter_id` cleared. Delete, restore and purge are
  logged in `admin_actions`. Storage files (Metzion images, work files) are not swept by the purge.

## Status
Live.

## Open tasks
T-021
