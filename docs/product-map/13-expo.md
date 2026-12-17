# 13. תערוכת הנגרות של Nagarim.B2B (`/app/expo`)

## Purpose
A digital supplier exhibition, three days at a time, edition by edition. Every registered
supplier gets one stand, in a numbered hall; registered carpentries walk it, see what is new, and
ask for a quote, details by email, or contact the supplier. No prices in the exhibition. First
edition: 26-28.1.2027, theme "חזרת התערוכות לישראל".

Work plan (owner-approved 2026-12-06/07): https://claude.ai/artifact/6UExjGtmMWw6cswYxYaJVd

## Entry points
- `/app/expo`: the ready stands, by hall number. A plain list until the hall map is built. 404 while
  the door is closed; a guest gets a registration prompt; the operator always sees it.
- `/app/expo/stands/[id]`: one supplier's stand: sign, offer, contact, items, demo video, gallery,
  catalogues. A signed-in carpentry sees it while the door is open, the stand is ready and the
  edition has not closed. The operator and the stand's own supplier get a preview at any time, which
  sends and counts nothing. Anyone else: 404.
- `/admin/expo`: the door switch (`site_switches.expo_door`). Open shows "התערוכה" at the top of the carpenters' menu and a strip on the phone; closed hides both and closes `/app/expo`. Below it, the edition form (dates in Israeli time,
deadlines). Creating an edition is what shows "תערוכה" in the suppliers' header.
- `/supplier/expo`: the stand editor. One line under the name (≤90), top image, exhibition offer (≤160), one https link, opt-out,
  items ("חדש לתערוכה" ≤160, explainer ≤1200, up to 30), images (≤50 a stand), one video
  (≤60s) per item, PDF catalogues with a name (≤10). Link to the preview. Shown in the header only while an edition has not closed.
- `/admin/expo` also lists the stands with their hall and booth; the operator can move one to a free place.
- `/supplier?tab=business`: "נסתר מהאתר" switch (`suppliers.hidden_from_site`).
- `/expo/exhibit` (owner, 2026-12-17): sign-up for a company that exhibits only, without joining the
  site. Behind `EXPO_EXHIBITORS_OPEN` (404 to the public while off; the operator previews). Creates a
  pending supplier with `hidden_from_site` and `expo_only`; the operator approves in `/admin/suppliers`
  (badge and filter "רק תערוכה", button "הפוך לספק באתר"), and the approval email opens the stand.
  An expo-only supplier's `/supplier` shows the way into the stand and the business details only.

## Code
- `src/lib/expo.ts`: booth label, media limits (video ≤60s and ≤50MB, ≤50 images a stand at ≤15MB, ≤10 PDF catalogues a stand at ≤50MB), stand
  readiness, supplier link check, edition phase. Client-safe.
- `src/lib/expo-server.ts`: `expoDoorOpen()` / `setExpoDoor()`. Closed when the switch cannot be read.
- `src/lib/expo-stand.ts`: current edition, a supplier's stand, readiness refresh (also after a
  logo or "מי אנחנו" change in the profile route), media paths.
- `src/lib/expo-visit.ts`: who may open a stand (`standVisit`, `loadStandView`), the stand list, and
  event recording.
- `src/app/api/app/expo/stands/[id]/{event,save,request}`: what a carpentry can do on a stand.
- `src/lib/supplier-question-server.ts`: `sendSupplierQuestion()`, shared with "פנה לספק". **This is
  where a carpentry's details reach a supplier.**
- `src/app/api/supplier/expo/{stand,items,media}`: the editor's writes. Media upload goes straight
  to storage: `sign` issues a one-time URL, the browser uploads, `commit` records it.
- `src/app/api/admin/expo/{door,editions,stands}`: operator only.
- `src/components/app/AppShell.tsx`: the door link, shown only while open.
- `src/lib/app/catalog-server.ts` `loadProducts()` and `src/lib/offer.ts`: leave out suppliers with
  `hidden_from_site`.
- `src/lib/supplier-application-server.ts`: the application shared by `/api/supplier-join` and
  `/api/expo/exhibit`; `src/lib/expo-exhibit-server.ts`: the sign-up switch.
- `src/lib/expo-purge.ts` + `/api/cron/expo-purge` (daily): stand files are deleted 6 months after the
  edition closes, with an email a week before (`purgeStep()` in `src/lib/expo.ts`).

## Data
Migration `20261207120000_expo_foundations`: `suppliers.hidden_from_site`, `suppliers.kind`
(`goods`/`service`), `expo_editions`, `expo_registrations`, `expo_stands`, `expo_items`,
`expo_media` (image and catalogue cap trigger, video ≤60s check; widened by `20261209170000_expo_video_60_catalogs`), `expo_events`, `site_switches` (`expo_door`), storage bucket `expo-media`.
Migration `20261213150000_expo_stand_page`: `expo_stands.hall` replaced by `hall_no`, plus `tagline`
and `hero_media_id`; `expo_assign_booth()`; `expo_media.title`; `expo_saves`; 10 catalogues.
Migration `20261217120000_expo_exhibitors`: `suppliers.expo_only`, `expo_stands.purge_warned_at` /
`media_purged_at`, and the survey groups as `admin_mailings` audiences.
All server-only (RLS on, no policy).

## Rules & invariants
- Only site-registered carpentries enter; only registered, approved suppliers get a stand.
- A stand shows on the map only when ready: logo, "מי אנחנו", at least one item.
- A supplier sees a carpentry's name only after that carpentry acted (email, quote, contact).
  Saving an item is private and never reveals the carpentry (owner, 2026-12-09).
- What the supplier learns, by action: view, item, video, catalogue, link, save, WhatsApp and call
  presses are counts only. "הצעת מחיר" and "שלחו לי פרטים במייל" send business name, contact, phone,
  city and the email if proven; the page says so beside the button. The supplier's own email is not
  shown on the stand, only the contact numbers they confirmed.
- "פעיל בתערוכה" shows only while the edition is running. No "available now" claim.
- `hidden_from_site` hides a supplier from catalogue, search, agent, supplier list and pages, and
  the campaign page. It does not stop quotes, messages or contact from the exhibition.
- No prices anywhere in the exhibition; pilot is free ("כרגע חינם עד סיום הפיילוט").
- An expo-only company needs a ח.פ like any supplier, uploads only after approval, and its stand files
  are kept 6 months after the edition closes (owner, 2026-12-17; terms annex section "expo").
- Uploads need an edition that has not closed: until the operator creates one in `/admin/expo`, the
  stand editor says there is none.
- The info desk and "הסוכן שלי" are keyword rules, never called AI.

## Halls (owner, 2026-12-09, supersedes the six category halls)
- Halls are numbered (אולם 1, אולם 2, ...), not by product category. Each stand is one supplier and
  carries the supplier's name. A supplier has exactly one stand, in one hall, and shows all its
  products there; it does not appear in other halls.
- A stand gets its hall and booth from `expo_assign_booth()` when it first becomes ready, 12 booths
  a hall (`EXPO_BOOTHS_PER_HALL`; the SQL default must match), and keeps them. The operator can move it.

## Status
Built: tables, hidden filter, door switch, edition form, stand editor, numbered halls, the stand page
and a plain stand list (2026-12-13). **Staging only, door closed.** None of the expo migrations is on
production; they must get there before code that filters on `hidden_from_site` is deployed.
Not built: the hall map, the saved list ("השמורים שלי"), the supplier's numbers screen, exhibition
registration, "הסוכן שלי" and the info desk. The launch dates are not fixed (owner, 2026-12-13).
