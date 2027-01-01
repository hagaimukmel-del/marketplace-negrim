# 3 · Agent chat (search assistant)
Verified: 2026-11-11

## Purpose
A Hebrew chat inside the carpenter app: the carpenter writes what they need, the assistant finds
products, shows the supplier price excl. VAT, adds to the cart, and passes a question to the
supplier ("שאלה לספק"). Named "עוזר הרכש" everywhere in the UI (owner, 2026-11-11; was "הסוכן" / "פקיד הקבלה"). Marketing copy may still say "הסוכן של נגרים B2B" (see CLAUDE.md §0 for what may be claimed).

## Entry points
| Where | What |
|---|---|
| Chat panel in `AppShell` | `components/chat/ChatContainer.tsx`, `ChatMessage.tsx`, titled "עוזר הרכש של נגרים B2B". Opened from a floating bubble (phone: round; desktop: "שאל את עוזר הרכש" pill; both hidden on the cart), a button beside the desktop search bar, and the sidebar |
| `POST /api/carpenter/search` | Runs the procurement agent on a message |
| `GET /api/carpenter/previous-products` | "What did I order last time" |
| `POST /api/carpenter/contact-supplier` | "שאלה לספק": stores a `supplier_contact_requests` row and emails the supplier (approved suppliers only, 10 per carpenter per hour, in memory) |
| `/api/carpenter/documents/retrieve` | Product documents; requires a signed-in carpenter |

## Code
`lib/procurement-agent.ts` (written quantity → search → one answer with buttons), `components/chat/*`.
The offers are the catalogue's own (`loadProducts` with the carpentry's city): the suggested
offer leads, so the agent names the same supplier and price as the catalogue, prefers suppliers
that deliver to the carpentry (T-026), and marks one that doesn't ("לא מגיע לאזור שלך"). A
supplier in "הצעה בלבד" mode (T-023) shows no price; its button is "בקש הצעת מחיר", which opens
the product page. "מוצר השבוע" (T-024) leads, labelled, when the search lands in its category.
A quantity written with a unit ("20 ק״ג", "3 דליים", `lib/agent-quantity.ts`) goes into the cart
rounded up to whole packs and the supplier's minimum; a quantity in another unit than the
product's is ignored and the answer says so. A bare number is never a quantity (it is usually a
model number). The API returns only the answer text and its buttons.
An order sentence ("הזמן לי לוח לבן וצירים, 20 יחידות, העדפה לספק X", T-003, `lib/agent-request.ts`)
is read as several products only when the whole sentence matches nothing fully: each part is
searched on its own and must match every word. The answer lists one product per part with its
cart quantity, says which parts were not found, offers "אפשרויות ל..." when a part has other
matches, and has one "הוסף הכול לעגלה" button. A preferred supplier ("העדפה לספק", "מעדיף את",
"אצל", "מספק") leads wherever it sells the product, and the answer says where it doesn't; a supplier
name without such a word stays a search word. A short follow-up starting with ו ("ובלבן?") narrows
the last search (client side, `ChatContainer.tsx`). The agent adds to the cart and sends the carpenter to `/app/order`; it never creates orders itself.
Product matching is `searchProducts()` in `lib/catalog-search.ts`, the same function the
catalogue search bar uses (Hebrew normalization, prefixes, plurals, a seed synonym list), over
live products only. The catalogue results page has "שאל את עוזר הרכש" (`AskAgentButton`, which opens
the chat already asking the query), and every agent answer with results has "כל התוצאות בקטלוג". A single match also gets "לדף המוצר".
A signed-out visitor who asks the chat gets an invitation to /join instead of the 401.
A single match (or a chosen option) also gets "שאלה לספק": the chat asks for the question, the next
message goes to that supplier instead of search ("ביטול" cancels), and the supplier gets it by email
with the carpenter's phone, WhatsApp and, once verified, their email as reply-to. It also lists in the
supplier console's orders tab. A search with no match says so and offers the catalogue; a partial
match says it is the closest, not a match.
Before searching, the chat answers three narrow shortcuts itself (`lib/agent-shortcuts.ts`): "בפעם שעברה"
lists past products with links, "ההזמנות שלי" lists orders with Hebrew statuses, and
"קח אותי ל..." / the page name alone opens that page ("קטלוג דבקים" and "גלגלי עגלה" are searches).
The agent answers two status questions from the carpentry's own rows (`lib/agent-status.ts`):
"מה מצב ההצעות שלי" lists quote requests with their state and any quoted price, and "הזמנה 1048
אושרה?" gives that order's status with a link (communication center spec, stage 6; drafting a
quote request from the chat is not built).
Voice input is on again since 2026-12-05 (owner; `VOICE_READY = true` in `ChatContainer.tsx`): the
mic uses the browser's speech recognition in `he-IL`, fills the input while the carpenter talks and
sends it when they stop. A denied microphone, no speech or a failed service shows a line under the
input; a browser without the API (Firefox) gets a greyed mic that says so. Tested in Chromium with a
simulated speech engine only, not yet on a real phone (T-001). It is speech-to-text into the same
keyword agent, not the announced "voice ordering in under a minute".
Tests: `lib/agent-chat.test.ts`, `lib/procurement-agent.test.ts`. Anything else, "הזמנה של דבק" included, is a
search. Every search logs one `agent.search` line (carpenter id, message, state, match count) for
the Vercel logs; messages are cut at 300 characters.

**Site questions, typos and the receptionist (2026-11-10, owner: "ממש פקיד הקבלה").**
`lib/site-knowledge.ts` holds what the site offers (invoices and payment, free for carpentries,
ordering, quotes and special price, מוצר השבוע, המציאון, נגרים עובדים ביחד, דרושים, messages,
delivery region, sign-in, documents, joining as a supplier, terms, contact, voice). A message that
matches a topic (typos forgiven) and no product fully gets the topic's answer and its pages as
buttons; when the rest of the message names a product ("הצעת מחיר לדבק PUR") the product answers
and the topic's page is a button. A message that splits into found products stays an order sentence.
`searchProducts()` forgives typos too: a word of 4+ letters found nowhere also matches catalogue
words one edit away (two from 7 letters); model numbers and short words stay exact. The chat opens
new pages by name (הצעות מחיר, דרושים, נגרים עובדים ביחד, הודעות, התראות, תקנון, בית). With a
written quantity at the offer's special-price threshold, the answer says a special price can be
asked for and adds "בקש מחיר מיוחד". "לא מצאתי" lists what else can be asked.
The agent has a face: a wooden figure with a headset (`components/chat/AgentAvatar.tsx`) on the
phone bubble, the desktop pill, the sidebar, the search-bar button, the chat header and each
answer. The greeting introduces it as עוזר הרכש (renamed 2026-11-11).
**Keep it true:** a feature that changes what carpenters can do updates `lib/site-knowledge.ts`
in the same commit.

## Data
`products`, `supplier_offers`, `product_specifications`, `product_documents`,
`supplier_contact_requests`.

## Rules & invariants
- **No LLM.** Intent parsing is keyword matching. Don't call it AI in UI or copy until that changes.
- Prices shown by the agent must match the catalogue, per base unit (a bug once showed ₪24/kg as ₪0.96).
- Answers come only from the catalogue, never from the internet (TODO.md "יועץ").
- Never show stock: `stock_qty` is a placeholder on synced rows, so the agent has no "במלאי"/"אזל".
- The chat and the search bar search through one function (`lib/catalog-search.ts`). Don't add a
  second matcher; extend that one, synonyms included.

## Status
Partial. Search, option selection, add-to-cart and the product-page link were tested by the owner
on the staging preview on 05.10 ("צריך אקרילי לבן" → found, added to cart). On 07.10 the agent was
run on 50 phrases over the staging catalogue (fixes: "KS351" without a space, Hebrew brand names,
the empty "לא מצאתי" answer, the result count). "שאלה לספק" was tested by the owner on staging on 07.10; its
table is on both databases. 18.10: stage 0 fixes (delivery region, quantity, navigation
shortcuts, one documents query instead of up to ten) and the order sentence (T-003) passed tests and build; not yet
run on staging. Missing: voice ordering, and an agent-level comparison answer.

## Open tasks
T-001, T-003, T-004, T-007, T-011
