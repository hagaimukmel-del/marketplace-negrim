import { expoDoorOpen } from '@/lib/expo-server'
import { EXPO_TITLE } from '@/lib/expo'
import { loadCurrentEdition, loadEditions } from '@/lib/expo-stand'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import DoorSwitch from './DoorSwitch'
import EditionForm from './EditionForm'
import StandPlaces, { type AdminStand } from './StandPlaces'

export const dynamic = 'force-dynamic'

async function loadStands(editionId: string): Promise<AdminStand[]> {
  const { data } = await getSupabaseAdmin()
    .from('expo_stands')
    .select('id, hall_no, booth_no, ready_at, opted_out, suppliers(company_name)')
    .eq('edition_id', editionId)
    .order('hall_no', { nullsFirst: false })
    .order('booth_no', { nullsFirst: false })
    .limit(1000)
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.suppliers.company_name,
    hallNo: row.hall_no,
    boothNo: row.booth_no,
    ready: Boolean(row.ready_at) && !row.opted_out,
  }))
}

/**
 * The exhibition for the operator: the door switch and the edition settings.
 * The live statistics join this page as the build goes on.
 */
export default async function ExpoAdminPage() {
  const [open, editions, current] = await Promise.all([expoDoorOpen(), loadEditions(), loadCurrentEdition()])
  const stands = current ? await loadStands(current.id) : []
  const nextNumber = (editions[0]?.number ?? 0) + 1
  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <h1 className="text-2xl font-bold text-stone-900">{EXPO_TITLE}</h1>
      <p className="mt-1 text-stone-600">המהדורה הראשונה: 26-28 בינואר 2027.</p>
      <DoorSwitch initialOpen={open} />
      {current && <StandPlaces stands={stands} />}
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
