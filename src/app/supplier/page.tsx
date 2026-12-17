import { redirect } from 'next/navigation'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { getSessionSupplier } from '@/lib/supplier-auth'
import { loadDelivery } from '@/lib/delivery'
import { loadOrderCc } from '@/lib/order-recipients'
import { loadSupplierDocs } from '@/lib/supplier-documents'
import { computeSales } from './sales'
import { loadPromoWeeks } from '@/lib/promo'
import { loadSupplierQuotes } from '@/lib/quotes-server'
import { deletedCarpenterIds } from '@/lib/carpenter-deletion-server'
import { priceModeOf } from '@/lib/price-mode'
import { loadContactSettings } from '@/lib/supplier-contact-server'
import { EXPOSURE_DAYS, loadExposureReport } from '@/lib/exposure'
import { loadThresholds } from '@/lib/special-price'
import { addDays, bookableWeeks, currentWeek } from '@/lib/promo-weeks'
import { mayEditPhoto, productsSoldByOthers } from '@/lib/product-photo-access'
import SupplierApp from './SupplierApp'
import {
  isTab,
  type CatalogPick,
  type CategoryOption,
  type ProductItem,
  type SupplierOrder,
  type Tab,
  type SupplierQuestion,
  type DeletedProduct,
} from './types'

export const dynamic = 'force-dynamic'

interface RawOffer {
  id: string
  product_id: string
  supplier_sku: string | null
  price_excl_vat: number | null
  stock_qty: number
  pack_label: string | null
  pack_qty: number | null
  min_order_qty: number
  is_active: boolean
  products: {
    name_he: string
    name_en: string | null
    description_he: string | null
    category_id: string | null
    brand: string | null
    mpn: string | null
    base_unit: string
    image_url: string | null
    created_by_supplier_id: string | null
    categories: { name_he: string } | null
  } | null
}

interface RawLine {
  id: string
  order_id: string
  product_name_he: string
  quantity: number
  unit_price_excl_vat: number
  line_total_excl_vat: number
  orders: {
    id: string
    carpenter_id: string | null
    order_number: string
    short_number: number | null
    status: string | null
    created_at: string | null
    business_name: string | null
    customer_name: string | null
    customer_phone: string | null
    address: string | null
    city: string | null
    notes: string | null
    payment_method: string | null
    confirmed_subtotal_excl_vat: number | null
    supplier_note: string | null
  } | null
}

/**
 * The supplier's own workspace.
 *
 * Everything is read on the server and scoped to the session's supplier: the
 * orders sent to them with only their own lines, the products they sell, and
 * their business details and terms. The tabs are one client app on top of that,
 * so moving between them is instant and nothing refetches until something is
 * saved.
 *
 * It opens on incoming orders when one is waiting — that is the thing a
 * supplier opens the site for — and on products otherwise.
 */
export default async function SupplierHome({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const supplier = await getSessionSupplier()
  if (!supplier) redirect('/supplier/join')

  const { tab } = await searchParams
  const supabase = getSupabaseAdmin()

  const [{ data: offers }, { data: lines }, { data: categories }, { data: catalogRows }, { data: questionRows }, delivery, orderCc, documents, myWeeks, liveWeeks, deletedCarpenters] = await Promise.all([
    supabase
      .from('supplier_offers')
      .select(
        'id, product_id, supplier_sku, price_excl_vat, stock_qty, pack_label, pack_qty, min_order_qty, is_active, ' +
          'products(name_he, name_en, description_he, category_id, brand, mpn, base_unit, image_url, created_by_supplier_id, categories(name_he))'
      )
      .eq('supplier_id', supplier.id)
      .limit(1000),
    supabase
      .from('order_items')
      .select(
        'id, order_id, product_name_he, quantity, unit_price_excl_vat, line_total_excl_vat, ' +
          'orders(id, carpenter_id, order_number, short_number, status, created_at, business_name, customer_name, customer_phone, address, city, notes, payment_method, confirmed_subtotal_excl_vat, supplier_note)'
      )
      .eq('supplier_id', supplier.id)
      .order('created_at', { ascending: false })
      .limit(5000),
    supabase
      .from('categories')
      .select('id, name_he, parent_category_id')
      .order('sort_order')
      .order('name_he'),
    // What already exists, so a supplier can say "I sell this too" instead of
    // typing a duplicate. What it is — never what anyone else charges for it.
    supabase
      .from('products')
      .select('id, name_he, name_en, description_he, category_id, brand, mpn, base_unit, image_url, categories(name_he)')
      .eq('is_active', true)
      .order('name_he')
      .limit(3000),
    // Questions carpenters sent from the agent chat, newest first
    supabase
      .from('supplier_contact_requests')
      .select('id, created_at, carpenter_id, message, carpenters(business_name, contact_name, phone), products(name_he)')
      .eq('supplier_id', supplier.id)
      .order('created_at', { ascending: false })
      .limit(20),
    loadDelivery([supplier.id]),
    loadOrderCc([supplier.id]),
    loadSupplierDocs(supplier.id),
    // "מוצר השבוע" (T-024): this supplier's bookings over the last half year
    // and the coming weeks, and which coming weeks anyone has taken.
    loadPromoWeeks({ from: addDays(currentWeek(), -26 * 7), to: bookableWeeks().at(-1)!, supplierId: supplier.id }),
    loadPromoWeeks({ from: bookableWeeks()[0], to: bookableWeeks().at(-1)!, statuses: ['requested', 'approved'] }),
    deletedCarpenterIds(),
  ])

  // Quote requests and the price mode (T-023, migration 20261011140000).
  const [quotes, priceMode, thresholds, contact] = await Promise.all([
    loadSupplierQuotes(supplier.id),
    priceModeOf(supplier.id),
    loadThresholds({ supplierId: supplier.id }),
    loadContactSettings(supplier.id),
  ])
  const exposure = await loadExposureReport([supplier.id])

  // Lines the supplier said it could not supply (migration 20261008140000).
  // Read on their own so a database without the column just has none.
  const { data: unavailableRows } = await supabase
    .from('order_items')
    .select('id')
    .eq('supplier_id', supplier.id)
    .eq('unavailable', true)
    .limit(5000)
  const unavailable = new Set((unavailableRows ?? []).map((row) => row.id))

  // Products the supplier deleted (migration 20261026190000), listed apart
  // under "נמחקו" with a restore button. Read on their own so a database
  // without the column just has none.
  const { data: deletedRows } = await supabase
    .from('supplier_offers')
    .select('id, deleted_at')
    .eq('supplier_id', supplier.id)
    .not('deleted_at', 'is', null)
    .limit(1000)
  const deletedAt = new Map((deletedRows ?? []).map((row) => [row.id, row.deleted_at as string]))

  const myLines = (lines ?? []) as unknown as RawLine[]

  // An order that also holds another supplier's lines is confirmed centrally.
  // Knowing that needs every line of those orders, not only this supplier's.
  const orderIds = [...new Set(myLines.map((line) => line.order_id))]
  const { data: everyLine } = orderIds.length
    ? await supabase.from('order_items').select('order_id, supplier_id').in('order_id', orderIds)
    : { data: [] as { order_id: string; supplier_id: string | null }[] }

  const suppliersByOrder = new Map<string, Set<string | null>>()
  for (const line of everyLine ?? []) {
    const set = suppliersByOrder.get(line.order_id) ?? new Set<string | null>()
    set.add(line.supplier_id)
    suppliersByOrder.set(line.order_id, set)
  }

  // Sheet products have no creator; their photo is open to a supplier who is
  // their only seller (see lib/product-photo-access).
  const rawOffers = (offers ?? []) as unknown as RawOffer[]
  const soldByOthers = await productsSoldByOthers(
    supabase,
    supplier.id,
    rawOffers.filter((offer) => offer.products && offer.products.created_by_supplier_id === null).map((offer) => offer.product_id)
  )

  const withSheet = new Set(documents.sheets.map((doc) => doc.productId))
  const allProducts: ProductItem[] = rawOffers
    .filter((offer) => offer.products)
    .map((offer) => {
      const product = offer.products!
      return {
        offerId: offer.id,
        productId: offer.product_id,
        name: product.name_he,
        nameEn: product.name_en,
        description: product.description_he,
        categoryId: product.category_id,
        categoryName: product.categories?.name_he ?? null,
        brand: product.brand,
        mpn: product.mpn,
        baseUnit: product.base_unit,
        imageUrl: product.image_url,
        price: offer.price_excl_vat == null ? null : Number(offer.price_excl_vat),
        stock: offer.stock_qty,
        sku: offer.supplier_sku,
        packLabel: offer.pack_label,
        packQty: offer.pack_qty == null ? null : Number(offer.pack_qty),
        minOrderQty: Number(offer.min_order_qty),
        specialMinQty: thresholds.get(offer.id)?.minQty ?? null,
        specialPackQty: thresholds.get(offer.id)?.setForPackQty ?? null,
        specialPrice: thresholds.get(offer.id)?.price ?? null,
        isActive: offer.is_active,
        canEditProduct: product.created_by_supplier_id === supplier.id,
        canEditPhoto: mayEditPhoto(supplier.id, product.created_by_supplier_id, soldByOthers.has(offer.product_id)),
        hasSheet: withSheet.has(offer.product_id),
      }
    })
    .sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
      return a.name.localeCompare(b.name, 'he')
    })

  const products = allProducts.filter((product) => !deletedAt.has(product.offerId))
  const deletedProducts: DeletedProduct[] = allProducts
    .filter((product) => deletedAt.has(product.offerId))
    .map((product) => ({ ...product, deletedAt: deletedAt.get(product.offerId)! }))
    .sort((a, b) => b.deletedAt.localeCompare(a.deletedAt))

  const byOrder = new Map<string, SupplierOrder>()
  for (const line of myLines) {
    if (!line.orders) continue
    const order = line.orders
    // A deleted carpentry's order still waiting for the supplier is on hold
    // until it is restored. Orders the supplier already handled stay: they are
    // the supplier's own record of a sale it made.
    if ((order.status ?? 'pending') === 'pending' && order.carpenter_id && deletedCarpenters.has(order.carpenter_id)) continue
    const entry = {
      id: line.id,
      name: line.product_name_he,
      quantity: line.quantity,
      unitPrice: Number(line.unit_price_excl_vat),
      lineTotal: Number(line.line_total_excl_vat),
      unavailable: unavailable.has(line.id),
    }
    const existing = byOrder.get(order.id)
    if (existing) {
      existing.lines.push(entry)
      existing.total += entry.lineTotal
      continue
    }
    byOrder.set(order.id, {
      id: order.id,
      // The number the carpenter sees and says on the phone.
      orderNumber: order.short_number ? `#${order.short_number}` : order.order_number,
      status: order.status ?? 'pending',
      createdAt: order.created_at ?? new Date(0).toISOString(),
      buyer: order.business_name || order.customer_name || 'נגרייה',
      customerKey: order.carpenter_id ?? `name:${order.business_name || order.customer_name || order.customer_phone || order.id}`,
      contactName: order.business_name ? order.customer_name : null,
      phone: order.customer_phone,
      address: [order.address, order.city].filter(Boolean).join(', ') || null,
      notes: order.notes,
      paymentTerms: order.payment_method,
      lines: [entry],
      total: entry.lineTotal,
      confirmedTotal:
        order.confirmed_subtotal_excl_vat == null ? null : Number(order.confirmed_subtotal_excl_vat),
      supplierNote: order.supplier_note,
      split: (suppliersByOrder.get(order.id)?.size ?? 1) > 1,
    })
  }

  const orders = [...byOrder.values()].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )

  const alreadySold = new Set(allProducts.map((product) => product.productId))
  const catalog: CatalogPick[] = (
    (catalogRows ?? []) as unknown as {
      id: string
      name_he: string
      name_en: string | null
      description_he: string | null
      category_id: string | null
      brand: string | null
      mpn: string | null
      base_unit: string
      image_url: string | null
      categories: { name_he: string } | null
    }[]
  )
    .filter((row) => !alreadySold.has(row.id))
    .map((row) => ({
      productId: row.id,
      name: row.name_he,
      nameEn: row.name_en,
      description: row.description_he,
      categoryId: row.category_id,
      categoryName: row.categories?.name_he ?? null,
      brand: row.brand,
      mpn: row.mpn,
      baseUnit: row.base_unit,
      imageUrl: row.image_url,
    }))

  const questions: SupplierQuestion[] = (questionRows ?? []).filter((row) => !deletedCarpenters.has(row.carpenter_id)).map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    carpenter: row.carpenters?.business_name ?? 'נגרייה',
    contactName: row.carpenters?.contact_name ?? null,
    phone: row.carpenters?.phone ?? null,
    productName: row.products?.name_he ?? null,
    message: row.message,
  }))

  const { data: siteRow, error: siteError } = await getSupabaseAdmin()
    .from('suppliers')
    .select('hidden_from_site')
    .eq('id', supplier.id)
    .maybeSingle()
  // Read on its own: on a database without migration 20261217120000 nobody is expo-only.
  const { data: expoRow } = await getSupabaseAdmin().from('suppliers').select('expo_only').eq('id', supplier.id).maybeSingle()
  const site = { ready: !siteError, hidden: Boolean(siteRow?.hidden_from_site), expoOnly: Boolean(expoRow?.expo_only) }

  const waiting = orders.filter((order) => order.status === 'pending').length
  const openQuotes = quotes.quotes.some((quote) => quote.state === 'requested')
  // An exhibition-only supplier has one screen of its own here: its business details.
  const initialTab: Tab = site.expoOnly ? 'business' : isTab(tab) ? tab : waiting > 0 || openQuotes ? 'orders' : 'products'

  return (
    <SupplierApp
      initialTab={initialTab}
      profile={{
        id: supplier.id,
        company_name: supplier.company_name,
        business_id: supplier.business_id,
        contact_name: supplier.contact_name,
        phone: supplier.phone,
        email: supplier.email,
        city: supplier.city,
        address: supplier.address,
        pickup_address: supplier.pickup_address,
        sells_note: supplier.sells_note,
        logo_url: supplier.logo_url,
        min_order_value_excl_vat:
          supplier.min_order_value_excl_vat == null ? null : Number(supplier.min_order_value_excl_vat),
        default_lead_time_days: supplier.default_lead_time_days,
        payment_terms: supplier.payment_terms ?? [],
        delivery_ready: delivery.ready,
        delivery_regions: delivery.bySupplier.get(supplier.id)?.regions ?? [],
        delivery_fee_excl_vat: delivery.bySupplier.get(supplier.id)?.feeExclVat ?? null,
        free_delivery_from_excl_vat: delivery.bySupplier.get(supplier.id)?.freeFromExclVat ?? null,
        order_cc_ready: orderCc.ready,
        order_cc_emails: orderCc.bySupplier.get(supplier.id) ?? [],
        price_mode: priceMode,
        contact,
        site,
      }}
      products={products}
      deletedProducts={deletedProducts}
      orders={orders}
      questions={questions}
      categories={(categories ?? []) as CategoryOption[]}
      catalog={catalog}
      sales={computeSales(orders, new Date())}
      exposure={{ days: EXPOSURE_DAYS, counts: exposure.recent.get(supplier.id)!, months: exposure.months.get(supplier.id)! }}
      documents={documents}
      promo={{ ready: myWeeks.ready, weeks: myWeeks.weeks, taken: liveWeeks.weeks.map((week) => week.weekStart) }}
      quotes={quotes}
    />
  )
}
