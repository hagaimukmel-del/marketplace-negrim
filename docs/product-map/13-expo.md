# 13. תערוכת הנגרות של Nagarim.B2B (`/app/expo`)

## Purpose
A digital supplier exhibition, three days at a time, edition by edition. Every registered
supplier gets a stand on a six-hall map; registered carpentries walk it, see what is new, and
ask for a quote, details by email, or contact the supplier. No prices in the exhibition. First
edition: 26-28.1.2027, theme "חזרת התערוכות לישראל".

Work plan (owner-approved 2026-12-06/07): https://claude.ai/artifact/6UExjGtmMWw6cswYxYaJVd

## Entry points
- `/app/expo`: placeholder. 404 while the door is closed; the operator always sees it.
- `/admin/expo`: the door switch (`site_switches.expo_door`). Open shows "התערוכה" at the top of the carpenters' menu and a strip on the phone; closed hides both and closes `/app/expo`. Below it, the edition form (dates in Israeli time,
deadlines). Creating an edition is what shows "תערוכה" in the suppliers' header.
- `/supplier/expo`: the stand editor. Hall, exhibition offer (≤160), one https link, opt-out,
  items ("חדש לתערוכה" ≤160, explainer ≤1200, up to 30), images (≤50 a stand) and one video
  (≤10s) per item. Shown in the header only while an edition has not closed.
- `/supplier?tab=business`: "נסתר מהאתר" switch (`suppliers.hidden_from_site`).

## Code
- `src/lib/expo.ts`: halls, media limits (video ≤60s and ≤50MB, ≤50 images a stand at ≤15MB, ≤5 PDF catalogues a stand at ≤50MB), stand
  readiness, supplier link check, edition phase. Client-safe.
- `src/lib/expo-server.ts`: `expoDoorOpen()` / `setExpoDoor()`. Closed when the switch cannot be read.
- `src/lib/expo-stand.ts`: current edition, a supplier's stand, readiness refresh (also after a
  logo or "מי אנחנו" change in the profile route), media paths.
- `src/app/api/supplier/expo/{stand,items,media}`: the editor's writes. Media upload goes straight
  to storage: `sign` issues a one-time URL, the browser uploads, `commit` records it.
- `src/app/api/admin/expo/{door,editions}`: operator only.
- `src/components/app/AppShell.tsx`: the door link, shown only while open.
- `src/lib/app/catalog-server.ts` `loadProducts()` and `src/lib/offer.ts`: leave out suppliers with
  `hidden_from_site`.

## Data
Migration `20261207120000_expo_foundations`: `suppliers.hidden_from_site`, `suppliers.kind`
(`goods`/`service`), `expo_editions`, `expo_registrations`, `expo_stands`, `expo_items`,
`expo_media` (image and catalogue cap trigger, video ≤60s check; widened by `20261209170000_expo_video_60_catalogs`), `expo_events`, `site_switches` (`expo_door`), storage bucket `expo-media`.
All server-only (RLS on, no policy).

## Rules & invariants
- Only site-registered carpentries enter; only registered, approved suppliers get a stand.
- A stand shows on the map only when ready: logo, "מי אנחנו", at least one item.
- A supplier sees a carpentry's name only after that carpentry acted (email, quote, contact).
  Saving an item is private and never reveals the carpentry (owner, 2026-12-09).
- `hidden_from_site` hides a supplier from catalogue, search, agent, supplier list and pages, and
  the campaign page. It does not stop quotes, messages or contact from the exhibition.
- No prices anywhere in the exhibition; pilot is free ("כרגע חינם עד סיום הפיילוט").
- The info desk and "הסוכן שלי" are keyword rules, never called AI.

## Halls (owner, 2026-12-09, supersedes the six category halls)
- Halls are numbered (אולם 1, אולם 2, ...), not by product category. Each stand is one supplier and
  carries the supplier's name. A supplier has exactly one stand, in one hall, and shows all its
  products there; it does not appear in other halls.
- Planned build (when the exhibition resumes): the supplier no longer picks a hall. A stand gets
  its hall and booth number automatically in the order stands become ready, a fixed number of
  booths per hall, and the operator can move a stand in /admin/expo. `expo_stands.hall` becomes a
  hall number (migration), the hall picker leaves the stand editor, and `EXPO_HALLS` is dropped.

## Status
Weeks 1-2 of 7: tables, hidden filter, door switch, edition form, the supplier's stand editor.
**Paused after week 2 (owner, 2026-12-09)** until the 14-day demand test (T-039, PR 97) has results.
Do not apply the migration to production meanwhile. Decided 2026-12-09: only registered carpentries
enter (no open viewing); videos up to 60 seconds and PDF catalogues, up to 5 a stand (migration
`20261209170000_expo_video_60_catalogs`, on staging). Catalogue upload and display are not built yet.
Decided 2026-12-09 (later): halls are **numbered** (אולם 1, 2, ...), not by product category, and
every stand carries the supplier's name; one stand per supplier, no signposts in other halls. The
code still has six category halls (`EXPO_HALLS`, the `expo_stands.hall` check, the hall picker in
the stand editor): replace them when work resumes. Open: how many halls, and who places a supplier
in a hall. Stand mockup: https://claude.ai/artifact/AyMMQQK8dHTUckcmxroQFz
Next if resumed: the carpenter side (registration, map, halls, stand page). The migration must reach production before the code
that filters on `hidden_from_site` is deployed.
