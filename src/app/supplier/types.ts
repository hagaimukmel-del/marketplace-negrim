/**
 * The shapes the supplier app passes around, and the two small helpers every
 * tab uses. Kept free of server-only imports so both the page and the client
 * tabs can read it.
 */

import type { PromoWeek } from '@/lib/promo-weeks'
import type { SupplierQuoteRequest } from '@/lib/quotes'

export type Tab = 'orders' | 'products' | 'sales' | 'promo' | 'business' | 'terms' | 'documents'

export const TABS: readonly Tab[] = ['orders', 'products', 'sales', 'promo', 'business', 'terms', 'documents']

export function isTab(value: unknown): value is Tab {
  return typeof value === 'string' && (TABS as readonly string[]).includes(value)
}

/**
 * The terms a supplier can offer. A fixed list, because free text would never
 * be comparable across suppliers, and a carpenter choosing between two of them
 * needs the same words on both.
 */
export const PAYMENT_TERMS = [
  'שוטף+30',
  'שוטף+60',
  'שוטף+90',
  'מזומן במסירה',
  'העברה מראש',
] as const

export interface SupplierProfile {
  id: string
  company_name: string
  business_id: string
  contact_name: string | null
  phone: string | null
  email: string | null
  city: string | null
  address: string | null
  pickup_address: string | null
  sells_note: string | null
  logo_url: string | null
  min_order_value_excl_vat: number | null
  default_lead_time_days: number | null
  payment_terms: string[]
  /** False on a database without migration 20261008130000; the regions form waits for it. */
  delivery_ready: boolean
  delivery_regions: string[]
  delivery_fee_excl_vat: number | null
  free_delivery_from_excl_vat: number | null
  /** False on a database without migration 20261011120000; the copies field waits for it. */
  order_cc_ready: boolean
  /** Who else gets a copy of each new order (warehouse, bookkeeping). */
  order_cc_emails: string[]
  /** "להציג מחירים / רק הצעת מחיר" (T-023); null on a database without migration 20261011140000. */
  price_mode: 'shown' | 'quote' | null
  /**
   * The numbers carpentries reach by WhatsApp and call from the product and
   * supplier pages (lib/supplier-contact). Until confirmed, the business phone.
   * ready is false on a database without migration 20261112130000.
   */
  contact: { ready: boolean; confirmedAt: string | null; phone: string | null; whatsapp: string | null }
  /**
   * "נסתר מהאתר": in the exhibition, out of the catalogue, search and supplier
   * list. ready is false on a database without migration 20261207120000.
   */
  /**
   * hidden: out of the catalogue ("נסתר מהאתר"). expoOnly: signed up for the
   * exhibition only (/expo/exhibit); the console shows the stand and the
   * business details, nothing about orders or products.
   */
  site: { ready: boolean; hidden: boolean; expoOnly: boolean }
}

export interface ProductItem {
  offerId: string
  productId: string
  name: string
  nameEn: string | null
  description: string | null
  categoryId: string | null
  categoryName: string | null
  brand: string | null
  mpn: string | null
  baseUnit: string
  imageUrl: string | null
  /** Per base unit, excl. VAT; null = listed without a price, carpenters ask for a quote. */
  price: number | null
  stock: number
  sku: string | null
  packLabel: string | null
  packQty: number | null
  minOrderQty: number
  /** Special price for quantity from this many base units; null = none (stage 1 RFQ rules). */
  specialMinQty: number | null
  /** The pack size the threshold was set for; when it differs from packQty the threshold waits for confirmation. */
  specialPackQty: number | null
  /** The special price per base unit, excl. VAT; null = the supplier answers each request itself. */
  specialPrice: number | null
  isActive: boolean
  /** Only the supplier who created a product may change what is shared. */
  canEditProduct: boolean
  /** May set the photo: the creator, or the only seller of a product without a creator (from the sheet). */
  canEditPhoto: boolean
  /** This supplier attached at least one technical sheet or guide to it. */
  hasSheet: boolean
}

/** A product the supplier deleted: off the catalogue, one click from coming back. */
export interface DeletedProduct extends ProductItem {
  deletedAt: string
}

/**
 * A product already in the catalogue that this supplier does not sell yet.
 * Never carries another supplier's price — only what the product is.
 */
export interface CatalogPick {
  productId: string
  name: string
  nameEn: string | null
  description: string | null
  categoryId: string | null
  categoryName: string | null
  brand: string | null
  mpn: string | null
  baseUnit: string
  imageUrl: string | null
}

export interface OrderLine {
  id: string
  name: string
  quantity: number
  unitPrice: number
  lineTotal: number
  /** The supplier marked it as not supplied when confirming. */
  unavailable: boolean
}

/** A carpenter's question from "שאלה לספק" in the agent chat. */
export interface SupplierQuestion {
  id: string
  createdAt: string
  carpenter: string
  contactName: string | null
  phone: string | null
  productName: string | null
  message: string
}

export interface SupplierOrder {
  id: string
  orderNumber: string
  status: string
  createdAt: string
  buyer: string
  /** Groups a carpentry's orders on the customers screen: its id, or its name on old orders. */
  customerKey: string
  contactName: string | null
  phone: string | null
  address: string | null
  notes: string | null
  paymentTerms: string | null
  lines: OrderLine[]
  total: number
  confirmedTotal: number | null
  supplierNote: string | null
  /** Also holds another supplier's lines, so it is confirmed centrally. */
  split: boolean
}

/** A file this supplier uploaded: a sheet on one product, or a catalogue for the whole business. */
export interface SupplierDoc {
  id: string
  productId: string | null
  productName: string | null
  title: string
  docType: string
  url: string
  fileName: string
  uploadedAt: string | null
}

export interface SupplierDocs {
  sheets: SupplierDoc[]
  catalogs: SupplierDoc[]
}

/** The "מנוי ופרסום" tab: this supplier's bookings, and which weeks are taken by anyone. */
export interface SupplierPromo {
  /** False on a database without migration 20261011130000; booking waits for it. */
  ready: boolean
  weeks: PromoWeek[]
  /** Bookable weeks already held by a request or an approval, from any supplier. Dates only. */
  taken: string[]
}

/** Quote requests from carpentries (T-023). */
export interface SupplierQuotes {
  /** False on a database without migration 20261011140000. */
  ready: boolean
  quotes: SupplierQuoteRequest[]
}

export interface CategoryOption {
  id: string
  name_he: string
  parent_category_id: string | null
}

/**
 * Every call from the supplier app goes through here, so a failure reads the
 * same on every screen: the server's own Hebrew message, or a plain fallback.
 */
export async function callApi<T = Record<string, unknown>>(
  url: string,
  init: RequestInit
): Promise<T> {
  const response = await fetch(url, init)
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>
  if (!response.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'הפעולה נכשלה')
  }
  return data as T
}

export function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

/** An Israeli mobile number as a WhatsApp link (lib/phone.ts), or null. */
export { whatsappUrl as whatsappLink } from '@/lib/phone'
