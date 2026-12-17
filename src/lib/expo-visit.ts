import 'server-only'

import { unitLabel } from '@/lib/catalog'
import { isAdmin } from '@/lib/admin-auth'
import { getSessionCarpenter, type SessionCarpenter } from '@/lib/carpenter-auth'
import { boothLabel, editionPhase, type ExpoClientEvent } from '@/lib/expo'
import { expoDoorOpen } from '@/lib/expo-server'
import { loadSupplierStand, type ExpoEdition, type StandMedia } from '@/lib/expo-stand'
import { priceModeOf } from '@/lib/price-mode'
import { activeThreshold } from '@/lib/quote-rules'
import { loadThresholds } from '@/lib/special-price'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { getSupplierId } from '@/lib/supplier-auth'
import type { SupplierContact } from '@/lib/supplier-contact'
import { loadSupplierContacts } from '@/lib/supplier-contact-server'

/**
 * The carpentry's side of a stand: who may open it, what it shows, and what is
 * written down.
 *
 * What a supplier learns about the carpentry (owner, 2026-12-09 and 13):
 *   views, videos, catalogues, saves, WhatsApp and call presses: numbers only.
 *   expo_events keeps carpenter_id so a count can tell one carpentry from ten
 *   presses; no supplier screen or report may read a name from it.
 *   "שלחו לי במייל" and "בקשת הצעת מחיר": name, contact, phone, city and a
 *   proven email. The one place that happens is sendSupplierQuestion()
 *   (lib/supplier-question-server.ts), or /api/carpenter/quotes for a product
 *   with the regular quote form.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface StandRow {
  id: string
  ready: boolean
  edition: ExpoEdition
  supplier: { id: string; name: string; email: string | null; city: string | null; logoUrl: string | null; about: string | null; approved: boolean }
}

async function loadStandRow(standId: string): Promise<StandRow | null> {
  if (!UUID.test(standId)) return null
  const { data } = await getSupabaseAdmin()
    .from('expo_stands')
    .select(
      'id, ready_at, opted_out, expo_editions!inner(id, number, title, theme, opens_at, closes_at, supplier_signup_deadline, stand_content_deadline), suppliers!inner(id, company_name, email, city, logo_url, sells_note, status)'
    )
    .eq('id', standId)
    .maybeSingle()
  if (!data) return null
  const { expo_editions: edition, suppliers: supplier } = data
  return {
    id: data.id,
    ready: Boolean(data.ready_at) && !data.opted_out,
    edition: {
      id: edition.id,
      number: edition.number,
      title: edition.title,
      theme: edition.theme,
      opensAt: edition.opens_at,
      closesAt: edition.closes_at,
      supplierSignupDeadline: edition.supplier_signup_deadline,
      standContentDeadline: edition.stand_content_deadline,
    },
    supplier: {
      id: supplier.id,
      name: supplier.company_name,
      email: supplier.email,
      city: supplier.city,
      logoUrl: supplier.logo_url,
      about: supplier.sells_note,
      approved: supplier.status === 'approved',
    },
  }
}

export interface StandVisit {
  row: StandRow
  carpenter: SessionCarpenter
}

async function visitOf(row: StandRow | null): Promise<StandVisit | null> {
  if (!row || !row.ready || !row.supplier.approved || editionPhase(row.edition) === 'after') return null
  const [carpenter, open] = await Promise.all([getSessionCarpenter(), expoDoorOpen()])
  return carpenter && open ? { row, carpenter } : null
}

/**
 * A registered carpentry standing at an open stand: signed in, the door open,
 * the stand ready and its supplier approved. Null for anyone else, so every
 * write route answers the same 404.
 */
export async function standVisit(standId: string): Promise<StandVisit | null> {
  return visitOf(await loadStandRow(standId))
}

export interface VisitItem {
  id: string
  productId: string | null
  title: string
  whatNew: string | null
  explainer: string | null
  images: string[]
  video: { url: string; seconds: number | null } | null
  /** The regular quote form applies (lib/quote-rules.ts); null sends a message instead. */
  quote: { unit: string; packLabel: string | null; packQty: number | null; minQty: number } | null
  saved: boolean
}

export interface StandView {
  id: string
  /** 'preview': the operator, or the supplier looking at its own stand. Nothing is sent or counted. */
  mode: 'visitor' | 'preview'
  ready: boolean
  supplier: { id: string; name: string; logoUrl: string | null; about: string | null; city: string | null; contact: SupplierContact | null }
  booth: string | null
  /** The edition is running right now. */
  live: boolean
  tagline: string | null
  offer: string | null
  externalUrl: string | null
  heroUrl: string | null
  items: VisitItem[]
  gallery: string[]
  catalogs: { id: string; title: string; url: string }[]
  saved: boolean
}

/** Which products may be asked about through the regular quote form, and from what quantity. */
async function quotesFor(supplierId: string, productIds: string[]): Promise<Map<string, NonNullable<VisitItem['quote']>>> {
  const out = new Map<string, NonNullable<VisitItem['quote']>>()
  if (!productIds.length) return out
  const { data } = await getSupabaseAdmin()
    .from('supplier_offers')
    .select('id, product_id, price_excl_vat, pack_label, pack_qty, min_order_qty, products!inner(base_unit, is_active)')
    .eq('supplier_id', supplierId)
    .eq('is_active', true)
    .in('product_id', productIds)
  const offers = (data ?? []).filter((offer) => offer.products.is_active)
  const [mode, thresholds] = await Promise.all([priceModeOf(supplierId), loadThresholds({ offerIds: offers.map((offer) => offer.id) })])
  for (const offer of offers) {
    const packQty = offer.pack_qty == null ? null : Number(offer.pack_qty)
    const quoteOnly = mode === 'quote' || offer.price_excl_vat == null
    const minQty = quoteOnly ? Number(offer.min_order_qty) || 1 : activeThreshold(thresholds.get(offer.id), packQty)
    if (minQty == null) continue
    out.set(offer.product_id, { unit: unitLabel(offer.products.base_unit), packLabel: offer.pack_label, packQty, minQty })
  }
  return out
}

/**
 * Everything the stand page shows, or null when this visitor may not see it:
 * a guest, another supplier, a closed door, or a stand that is not ready. The
 * operator and the stand's own supplier may look at any time, as a preview.
 */
export async function loadStandView(standId: string): Promise<{ view: StandView; visit: StandVisit | null } | null> {
  const row = await loadStandRow(standId)
  if (!row) return null
  const visit = await visitOf(row)
  if (!visit) {
    const [admin, ownId] = await Promise.all([isAdmin(), getSupplierId()])
    if (!admin && !(ownId === row.supplier.id && row.supplier.approved)) return null
  }

  const supabase = getSupabaseAdmin()
  const [stand, contacts, saves] = await Promise.all([
    loadSupplierStand(row.edition, { id: row.supplier.id, logo_url: row.supplier.logoUrl, sells_note: row.supplier.about }),
    loadSupplierContacts([row.supplier.id]),
    visit
      ? supabase.from('expo_saves').select('item_id').eq('carpenter_id', visit.carpenter.id).eq('stand_id', row.id).then(({ data }) => data ?? [])
      : Promise.resolve([]),
  ])
  const quotes = await quotesFor(row.supplier.id, stand.items.flatMap((item) => (item.productId ? [item.productId] : [])))
  const savedItems = new Set(saves.map((save) => save.item_id))
  const of = (itemId: string | null, kind: StandMedia['kind']) => stand.media.filter((m) => m.itemId === itemId && m.kind === kind)

  const items: VisitItem[] = stand.items.map((item) => {
    const uploaded = of(item.id, 'image').map((m) => m.url)
    const video = of(item.id, 'video')[0]
    return {
      id: item.id,
      productId: item.productId,
      title: item.title,
      whatNew: item.whatNew,
      explainer: item.explainer,
      images: uploaded.length ? uploaded : item.imageUrl ? [item.imageUrl] : [],
      video: video ? { url: video.url, seconds: video.durationSeconds } : null,
      quote: (item.productId && quotes.get(item.productId)) || null,
      saved: savedItems.has(item.id),
    }
  })
  const galleryMedia = of(null, 'image')
  const hero = galleryMedia.find((m) => m.id === stand.heroMediaId) ?? galleryMedia[0]

  return {
    visit,
    view: {
      id: row.id,
      mode: visit ? 'visitor' : 'preview',
      ready: row.ready,
      supplier: {
        id: row.supplier.id,
        name: row.supplier.name,
        logoUrl: row.supplier.logoUrl,
        about: row.supplier.about,
        city: row.supplier.city,
        contact: contacts.get(row.supplier.id) ?? null,
      },
      booth: boothLabel(stand.hallNo, stand.boothNo),
      live: editionPhase(row.edition) === 'open',
      tagline: stand.tagline,
      offer: stand.offerText,
      externalUrl: stand.externalUrl,
      heroUrl: hero?.url ?? items.find((item) => item.images.length)?.images[0] ?? null,
      items,
      gallery: galleryMedia.filter((m) => m.id !== hero?.id).map((m) => m.url),
      catalogs: of(null, 'catalog').map((m, index) => ({ id: m.id, title: m.title ?? `קטלוג ${index + 1}`, url: m.url })),
      saved: savedItems.has(null),
    },
  }
}

/** An item of this stand, or null: a browser may name only what stands there. */
export async function visitItem(row: StandRow, itemId: unknown): Promise<{ id: string; productId: string | null; title: string; whatNew: string | null; explainer: string | null } | null> {
  if (typeof itemId !== 'string' || !UUID.test(itemId)) return null
  const { data } = await getSupabaseAdmin()
    .from('expo_items')
    .select('id, product_id, title_he, what_new, explainer, products(name_he)')
    .eq('id', itemId)
    .eq('edition_id', row.edition.id)
    .eq('supplier_id', row.supplier.id)
    .maybeSingle()
  if (!data) return null
  return { id: data.id, productId: data.product_id, title: data.title_he ?? data.products?.name_he ?? '', whatNew: data.what_new, explainer: data.explainer }
}

/** One row in expo_events. Best effort: counting never fails what it counts. */
export async function recordStandEvent(visit: StandVisit, kind: ExpoClientEvent | 'stand_view' | 'save' | 'email_me', item?: { id: string; productId: string | null } | null): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('expo_events')
    .insert({
      edition_id: visit.row.edition.id,
      carpenter_id: visit.carpenter.id,
      supplier_id: visit.row.supplier.id,
      item_id: item?.id ?? null,
      product_id: item?.productId ?? null,
      kind,
    })
  if (error) console.error('[expo] event not recorded:', error.message)
}

export interface StandCard {
  id: string
  name: string
  logoUrl: string | null
  tagline: string | null
  hallNo: number
  boothNo: number
  saved: boolean
}

/** The stands of one edition a carpentry may walk to, in hall and booth order. */
export async function listStands(editionId: string, carpenterId: string | null): Promise<StandCard[]> {
  const supabase = getSupabaseAdmin()
  const [{ data }, { data: saves }] = await Promise.all([
    supabase
      .from('expo_stands')
      .select('id, hall_no, booth_no, tagline, suppliers!inner(company_name, logo_url, status)')
      .eq('edition_id', editionId)
      .eq('opted_out', false)
      .not('ready_at', 'is', null)
      .not('booth_no', 'is', null)
      .eq('suppliers.status', 'approved')
      .order('hall_no')
      .order('booth_no')
      .limit(1000),
    carpenterId ? supabase.from('expo_saves').select('stand_id').eq('carpenter_id', carpenterId) : Promise.resolve({ data: [] as { stand_id: string }[] }),
  ])
  const saved = new Set((saves ?? []).map((save) => save.stand_id))
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.suppliers.company_name,
    logoUrl: row.suppliers.logo_url,
    tagline: row.tagline,
    hallNo: row.hall_no as number,
    boothNo: row.booth_no as number,
    saved: saved.has(row.id),
  }))
}
