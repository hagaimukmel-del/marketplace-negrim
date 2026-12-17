import { expoDoorOpen } from '@/lib/expo-server'
import { EXPO_TITLE, standGaps } from '@/lib/expo'
import { loadCurrentEdition, loadEditions } from '@/lib/expo-stand'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import DoorSwitch from './DoorSwitch'
import EditionForm from './EditionForm'
import StandPlaces, { type AdminStand } from './StandPlaces'

export const dynamic = 'force-dynamic'

async function loadStands(editionId: string): Promise<{ stands: AdminStand[]; notStarted: { id: string; name: string }[] }> {
  const supabase = getSupabaseAdmin()
  const [{ data }, { data: items }, { data: expoRows }] = await Promise.all([
    supabase
      .from('expo_stands')
      .select('id, supplier_id, hall_no, booth_no, ready_at, opted_out, suppliers(company_name, logo_url, sells_note)')
      .eq('edition_id', editionId)
      .order('hall_no', { nullsFirst: false })
      .order('booth_no', { nullsFirst: false })
      .limit(1000),
    supabase.from('expo_items').select('supplier_id').eq('edition_id', editionId).limit(20000),
    // Exhibition-only companies (migration 20261217120000; none without it).
    supabase.from('suppliers').select('id, company_name').eq('expo_only', true).eq('status', 'approved').limit(1000),
  ])
  const itemsBy = new Map<string, number>()
  for (const item of items ?? []) itemsBy.set(item.supplier_id, (itemsBy.get(item.supplier_id) ?? 0) + 1)
  const expoOnly = new Set((expoRows ?? []).map((row) => row.id))
  const stands = (data ?? []).map((row) => ({
    id: row.id,
    name: row.suppliers.company_name,
    hallNo: row.hall_no,
    boothNo: row.booth_no,
    ready: Boolean(row.ready_at) && !row.opted_out,
    expoOnly: expoOnly.has(row.supplier_id),
    gaps: standGaps({ hasLogo: Boolean(row.suppliers.logo_url), about: row.suppliers.sells_note, itemCount: itemsBy.get(row.supplier_id) ?? 0 }),
  }))
  // A stand row is opened by the first item, so an approved exhibitor that has
  // not added one yet has none: listed apart, so nobody waits on them unseen.
  const withStand = new Set((data ?? []).map((row) => row.supplier_id))
  const notStarted = (expoRows ?? []).filter((row) => !withStand.has(row.id)).map((row) => ({ id: row.id, name: row.company_name }))
  return { stands, notStarted }
}

/**
 * The exhibition for the operator: the door switch and the edition settings.
 * The live statistics join this page as the build goes on.
 */
export default async function ExpoAdminPage() {
  const [open, editions, current] = await Promise.all([expoDoorOpen(), loadEditions(), loadCurrentEdition()])
  const { stands, notStarted } = current ? await loadStands(current.id) : { stands: [], notStarted: [] }
  const nextNumber = (editions[0]?.number ?? 0) + 1
  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <h1 className="text-2xl font-bold text-stone-900">{EXPO_TITLE}</h1>
      <p className="mt-1 text-stone-600">המהדורה הראשונה: 26-28 בינואר 2027.</p>
      <DoorSwitch initialOpen={open} />
      {current && <StandPlaces stands={stands} notStarted={notStarted} />}
      {editions.map((edition) => (
        <EditionForm
          key={edition.id}
          initial={{
            id: edition.id,
            number: edition.number,
            theme: edition.theme ?? '',
            opensAt: edition.opensAt,
            closesAt: edition.closesAt,
            supplierSignupDeadline: edition.supplierSignupDeadline,
            standContentDeadline: edition.standContentDeadline,
          }}
        />
      ))}
      {editions.length === 0 && (
        <EditionForm
          initial={{
            id: null,
            number: nextNumber,
            theme: 'חזרת התערוכות לישראל',
            opensAt: null,
            closesAt: null,
            supplierSignupDeadline: null,
            standContentDeadline: null,
          }}
        />
      )}
    </main>
  )
}
