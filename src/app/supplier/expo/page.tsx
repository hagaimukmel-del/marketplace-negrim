import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { getSessionSupplier } from '@/lib/supplier-auth'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { loadCurrentEdition, loadSupplierStand } from '@/lib/expo-stand'
import { EXPO_TITLE } from '@/lib/expo'
import StandEditor, { type CatalogOption } from './StandEditor'

export const dynamic = 'force-dynamic'

/**
 * The supplier prepares its stand for the next edition (work plan week 2).
 * Every approved supplier has one; it shows on the map once it is ready.
 */
export default async function SupplierExpoPage() {
  const supplier = await getSessionSupplier()
  if (!supplier) redirect(`/supplier/join?next=${encodeURIComponent('/supplier/expo')}`)

  const edition = await loadCurrentEdition()
  if (!edition) {
    return (
      <div className="space-y-3">
        <Link href="/supplier" className="inline-flex items-center gap-1 text-base font-semibold text-stone-600">
          <ChevronRight size={16} /> לממשק
        </Link>
        <h1 className="m-0 text-xl font-bold text-stone-900">{EXPO_TITLE}</h1>
        <p className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-stone-600">
          אין כרגע מהדורה בהכנה. נודיע לכם במייל כשתיפתח ההרשמה למהדורה הבאה.
        </p>
      </div>
    )
  }

  const [stand, { data: offers }] = await Promise.all([
    loadSupplierStand(edition, supplier),
    getSupabaseAdmin()
      .from('supplier_offers')
      .select('product_id, products(name_he, image_url)')
      .eq('supplier_id', supplier.id)
      .eq('is_active', true)
      .limit(1000),
  ])

  const catalog: CatalogOption[] = []
  const seen = new Set<string>()
  for (const row of offers ?? []) {
    const product = row.products as { name_he: string; image_url: string | null } | null
    if (!product || seen.has(row.product_id)) continue
    seen.add(row.product_id)
    catalog.push({ id: row.product_id, name: product.name_he, imageUrl: product.image_url })
  }
  catalog.sort((a, b) => a.name.localeCompare(b.name, 'he'))

  return (
    <div className="space-y-4">
      <Link href="/supplier" className="inline-flex items-center gap-1 text-base font-semibold text-stone-600">
        <ChevronRight size={16} /> לממשק
      </Link>
      <StandEditor
        stand={stand}
        catalog={catalog}
        hasLogo={Boolean(supplier.logo_url)}
        hasAbout={Boolean(supplier.sells_note?.trim())}
        company={supplier.company_name}
      />
    </div>
  )
}
