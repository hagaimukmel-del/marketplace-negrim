import 'server-only'

import { randomUUID } from 'node:crypto'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { EXPO_CATALOG_TYPES, EXPO_IMAGE_TYPES, EXPO_VIDEO_TYPES, type MediaKind, standGaps, type HallKey, type ReadinessGap } from '@/lib/expo'

/**
 * A supplier's stand in one edition: the data behind /supplier/expo and the
 * routes under /api/supplier/expo. Every function takes the supplier id from
 * the session, never from the request.
 */

export const EXPO_BUCKET = 'expo-media'
export type { MediaKind }

export interface ExpoEdition {
  id: string
  number: number
  title: string
  theme: string | null
  opensAt: string
  closesAt: string
  supplierSignupDeadline: string | null
  standContentDeadline: string | null
}

export interface StandItem {
  id: string
  productId: string | null
  title: string
  imageUrl: string | null
  whatNew: string | null
  explainer: string | null
  sortOrder: number
}

export interface StandMedia {
  id: string
  itemId: string | null
  kind: MediaKind
  url: string
  durationSeconds: number | null
}

export interface SupplierStand {
  edition: ExpoEdition
  hall: HallKey | null
  boothNo: number | null
  offerText: string | null
  externalUrl: string | null
  optedOut: boolean
  readyAt: string | null
  gaps: ReadinessGap[]
  items: StandItem[]
  media: StandMedia[]
  imageCount: number
  catalogCount: number
}

function toEdition(row: {
  id: string
  number: number
  title: string
  theme: string | null
  opens_at: string
  closes_at: string
  supplier_signup_deadline: string | null
  stand_content_deadline: string | null
}): ExpoEdition {
  return {
    id: row.id,
    number: row.number,
    title: row.title,
    theme: row.theme,
    opensAt: row.opens_at,
    closesAt: row.closes_at,
    supplierSignupDeadline: row.supplier_signup_deadline,
    standContentDeadline: row.stand_content_deadline,
  }
}

const EDITION_COLUMNS = 'id, number, title, theme, opens_at, closes_at, supplier_signup_deadline, stand_content_deadline'

/**
 * The edition suppliers prepare for now: the next one that has not closed.
 * Null when none is planned, or on a database without the expo migration.
 */
export async function loadCurrentEdition(now: Date = new Date()): Promise<ExpoEdition | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('expo_editions')
    .select(EDITION_COLUMNS)
    .gt('closes_at', now.toISOString())
    .order('opens_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (error || !data) return null
  return toEdition(data)
}

export async function loadEditions(): Promise<ExpoEdition[]> {
  const { data, error } = await getSupabaseAdmin().from('expo_editions').select(EDITION_COLUMNS).order('number', { ascending: false })
  if (error || !data) return []
  return data.map(toEdition)
}

export function publicMediaUrl(path: string): string {
  return getSupabaseAdmin().storage.from(EXPO_BUCKET).getPublicUrl(path).data.publicUrl
}

export async function loadSupplierStand(edition: ExpoEdition, supplier: { id: string; logo_url: string | null; sells_note: string | null }): Promise<SupplierStand> {
  const supabase = getSupabaseAdmin()
  const [{ data: stand }, { data: items }, { data: media }] = await Promise.all([
    supabase
      .from('expo_stands')
      .select('hall, booth_no, offer_text, external_url, opted_out, ready_at')
      .eq('edition_id', edition.id)
      .eq('supplier_id', supplier.id)
      .maybeSingle(),
    supabase
      .from('expo_items')
      .select('id, product_id, title_he, what_new, explainer, sort_order, products(name_he, image_url)')
      .eq('edition_id', edition.id)
      .eq('supplier_id', supplier.id)
      .order('sort_order')
      .order('created_at'),
    supabase
      .from('expo_media')
      .select('id, item_id, kind, storage_path, duration_seconds, sort_order')
      .eq('edition_id', edition.id)
      .eq('supplier_id', supplier.id)
      .order('sort_order')
      .order('created_at'),
  ])

  const standItems: StandItem[] = (items ?? []).map((row) => {
    const product = row.products as { name_he: string; image_url: string | null } | null
    return {
      id: row.id,
      productId: row.product_id,
      title: row.title_he ?? product?.name_he ?? '',
      imageUrl: product?.image_url ?? null,
      whatNew: row.what_new,
      explainer: row.explainer,
      sortOrder: row.sort_order,
    }
  })
  const standMedia: StandMedia[] = (media ?? []).map((row) => ({
    id: row.id,
    itemId: row.item_id,
    kind: row.kind === 'video' || row.kind === 'catalog' ? row.kind : 'image',
    url: publicMediaUrl(row.storage_path),
    durationSeconds: row.duration_seconds == null ? null : Number(row.duration_seconds),
  }))

  return {
    edition,
    hall: (stand?.hall as HallKey | undefined) ?? null,
    boothNo: stand?.booth_no ?? null,
    offerText: stand?.offer_text ?? null,
    externalUrl: stand?.external_url ?? null,
    optedOut: stand?.opted_out ?? false,
    readyAt: stand?.ready_at ?? null,
    gaps: standGaps({ hasLogo: Boolean(supplier.logo_url), about: supplier.sells_note, itemCount: standItems.length }),
    items: standItems,
    media: standMedia,
    imageCount: standMedia.filter((m) => m.kind === 'image').length,
    catalogCount: standMedia.filter((m) => m.kind === 'catalog').length,
  }
}

/**
 * Sets or clears ready_at after any change to the stand or to the supplier's
 * logo and "about". A stand appears on the map only while ready (decision 3).
 */
export async function refreshReadiness(editionId: string, supplierId: string): Promise<void> {
  const supabase = getSupabaseAdmin()
  const [{ data: supplier }, { count }, { data: stand }] = await Promise.all([
    supabase.from('suppliers').select('logo_url, sells_note').eq('id', supplierId).maybeSingle(),
    supabase.from('expo_items').select('id', { count: 'exact', head: true }).eq('edition_id', editionId).eq('supplier_id', supplierId),
    supabase.from('expo_stands').select('ready_at').eq('edition_id', editionId).eq('supplier_id', supplierId).maybeSingle(),
  ])
  if (!stand) return
  const ready = standGaps({ hasLogo: Boolean(supplier?.logo_url), about: supplier?.sells_note ?? null, itemCount: count ?? 0 }).length === 0
  if (ready === Boolean(stand.ready_at)) return
  await supabase
    .from('expo_stands')
    .update({ ready_at: ready ? new Date().toISOString() : null, updated_at: new Date().toISOString() })
    .eq('edition_id', editionId)
    .eq('supplier_id', supplierId)
}

/**
 * After a logo or "מי אנחנו" change: the stand in the current edition may have
 * become ready, or stopped being ready. Best effort: a database without the
 * expo tables, or no edition at all, changes nothing and throws nothing.
 */
export async function refreshCurrentReadiness(supplierId: string): Promise<void> {
  try {
    const edition = await loadCurrentEdition()
    if (edition) await refreshReadiness(edition.id, supplierId)
  } catch (error) {
    console.error('Expo readiness refresh failed:', error)
  }
}

const EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'application/pdf': 'pdf',
}

/** Where one upload goes: under the edition and the supplier, so a commit can check whose it is. */
export function mediaPath(editionId: string, supplierId: string, type: string): string | null {
  const extension = EXTENSION[type]
  if (!extension) return null
  return `${editionId}/${supplierId}/${randomUUID()}.${extension}`
}

/** A path this supplier may commit: its own folder in this edition, a name we would have issued. */
export function ownsMediaPath(path: string, editionId: string, supplierId: string): boolean {
  const pattern = new RegExp(`^${editionId}/${supplierId}/[0-9a-f-]{36}\\.(jpg|png|webp|mp4|mov|webm|pdf)$`)
  return pattern.test(path)
}

export function mediaKindOf(type: string): MediaKind | null {
  if ((EXPO_IMAGE_TYPES as readonly string[]).includes(type)) return 'image'
  if ((EXPO_VIDEO_TYPES as readonly string[]).includes(type)) return 'video'
  if ((EXPO_CATALOG_TYPES as readonly string[]).includes(type)) return 'catalog'
  return null
}

/** Image or video by the extension we issued, so a commit cannot relabel an upload. */
export function pathKind(path: string): MediaKind | null {
  const extension = path.slice(path.lastIndexOf('.') + 1)
  if (['jpg', 'png', 'webp'].includes(extension)) return 'image'
  if (['mp4', 'mov', 'webm'].includes(extension)) return 'video'
  if (extension === 'pdf') return 'catalog'
  return null
}
