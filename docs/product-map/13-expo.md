# 13. תערוכת הנגרות של Nagarim.B2B (`/app/expo`)

## Purpose
A digital supplier exhibition, three days at a time, edition by edition. Every registered
supplier gets a stand on a six-hall map; registered carpentries walk it, see what is new, and
ask for a quote, details by email, or contact the supplier. No prices in the exhibition. First
edition: 26-28.1.2027, theme "חזרת התערוכות לישראל".

Work plan (owner-approved 2026-12-06/07): https://claude.ai/artifact/6UExjGtmMWw6cswYxYaJVd

## Entry points
- `/app/expo`: placeholder. 404 while the door is closed; the operator always sees it.
- `/admin/expo`: the door switch (`site_switches.expo_door`). Open shows "התערוכה" at the top of the carpenters' menu and a strip on the phone; closed hides both and closes `/app/expo`.

## Code
- `src/lib/expo.ts`: halls, media limits (video ≤10s, ≤50 images a stand, 15MB a file), stand
  readiness, supplier link check, edition phase. Client-safe.
- `src/lib/expo-server.ts`: `expoDoorOpen()` / `setExpoDoor()`. Closed when the switch cannot be read.
- `src/components/app/AppShell.tsx`: the door link, shown only while open.
- `src/lib/app/catalog-server.ts` `loadProducts()` and `src/lib/offer.ts`: leave out suppliers with
  `hidden_from_site`.

## Data
Migration `20261207120000_expo_foundations`: `suppliers.hidden_from_site`, `suppliers.kind`
(`goods`/`service`), `expo_editions`, `expo_registrations`, `expo_stands`, `expo_items`,
`expo_media` (image cap trigger, video ≤10s check), `expo_events`, `site_switches` (`expo_door`), storage bucket `expo-media`.
All server-only (RLS on, no policy).

## Rules & invariants
- Only site-registered carpentries enter; only registered, approved suppliers get a stand.
- A stand shows on the map only when ready: logo, "מי אנחנו", at least one item.
- A supplier sees a carpentry's name only after that carpentry acted (email, quote, save, contact).
- `hidden_from_site` hides a supplier from catalogue, search, agent, supplier list and pages, and
  the campaign page. It does not stop quotes, messages or contact from the exhibition.
- No prices anywhere in the exhibition; pilot is free ("כרגע חינם עד סיום הפיילוט").
- The info desk and "הסוכן שלי" are keyword rules, never called AI.

## Status
Week 1 of 7: tables and the hidden filter. The migration must reach production before the code
that filters on `hidden_from_site` is deployed.
