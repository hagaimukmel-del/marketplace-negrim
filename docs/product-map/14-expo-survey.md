# 14. בדיקת ביקוש — תערוכת הנגרות (`/expo/*`)

Verified: 2026-12-09.

## Purpose
A demand check before building the full exhibition module (area 13, frozen on its own branch):
three public pages ask suppliers and carpenters, without registration, whether they would come to
a planned carpentry exhibition. The operator reads the answers, the reasons and the leads in
`/admin/expo-survey`. Spec by the owner, 2026-12-09.

## Entry points
- Public: `/expo/suppliers`, `/expo/carpenters`, `/expo/about?audience=supplier|carpenter`.
  No shared `/expo` page (owner). All `noindex`.
- API: `POST /api/expo/vote` (vote, follow-up answers, contact, consent; one row per visitor and
  audience, updated in place), `POST /api/expo/event` (client measurement events).
- Admin: `/admin/expo-survey` (nav "בדיקת ביקוש"), `POST /api/admin/expo-survey` (status, note, targets).

## Code
- `src/lib/expo-survey.ts`: vocabulary (answers, interests, supplier fields, reasons, statuses,
  targets), consent text and version, UTM helpers, `parseVote`, CSV, `summarize`. Tests in
  `expo-survey.test.ts`.
- `src/lib/expo-survey-server.ts`: the switch (`EXPO_SURVEY_OPEN`), `saveVote`, events, IP hash,
  admin reads and writes.
- `src/app/api/expo/guard.ts`: switch, same origin, body size, rate limit, shared by both routes.
- `src/app/expo/`: pages and all copy (`content.ts`). `src/components/expo/`: `VoteBox`,
  `ExpoTracker`, `ExpoFaq`, `AudienceSwitch`, header and footer, and `expo-client.ts`
  (anonymous visitor id, first-touch UTM, `track`).
- Illustrations in `public/expo/`, each captioned "המחשה רעיונית של התערוכה המתוכננת".

## Data
Migration `20261209150000_expo_survey`: `expo_survey_responses` (unique visitor_id + audience,
status, admin note, consent at + version, first-touch UTM, ip_hash, is_test),
`expo_survey_events` (the 11 measurement events), `expo_survey_targets` (seeded 10/6/50/30).
RLS on, no policy: service role only, no public read.

## Rules & invariants
- Interest (the vote) and commitment (the status "אישר השתתפות עקרונית", set by the operator after
  a call) are separate fields.
- Consent is its own unticked checkbox, stored with a timestamp and `CONSENT_VERSION`. Without it a
  contact is kept for this check only.
- No user is created, no mail is sent, nothing is shared with suppliers, and no phone, email or
  name reaches an external analytics system. The visitor id is a random UUID in localStorage; no
  fingerprinting. IPs are stored only as a salted hash for rate limiting.
- Bots: honeypot, minimum time on page, same-origin check, 8 KB body cap, 20 votes and 300 events
  an hour per IP hash. A bot gets `ok` and nothing is saved.
- Privacy: a paragraph in `/terms#privacy`; data kept `EXPO_SURVEY_RETENTION_MONTHS` (6) after
  the check ends, then deleted by hand.
- No date, no visitor numbers, no AI agent and no payments in the copy.
- While the switch is off, the public gets 404; the operator sees the pages with a preview strip,
  and the operator's own votes are saved with `is_test=true` and left out of the report.

## Supplier groups (owner, 2026-12-17)
`/admin/expo-survey` lists the supplier respondents in three tabs (כן / אולי / לא) and sends one
general message to a group, with a ready, editable template per answer
(`src/lib/expo-survey-templates.ts`), through the "מייל לכולם" machinery (preview, test copy,
history). Only respondents who ticked consent and left an email are mailed, never as advertising
(`maySurveyRespondentBeMailed()` in `src/lib/admin-mail-rules.ts`). No automatic invitation.

## Status
Built on 2026-12-09, merged in PR #97, tested end to end against a local database. Migration not
applied yet, switch off. See T-039.

## Open tasks
T-039
