import { expoDoorOpen } from '@/lib/expo-server'
import { EXPO_TITLE } from '@/lib/expo'
import { loadEditions } from '@/lib/expo-stand'
import DoorSwitch from './DoorSwitch'
import EditionForm from './EditionForm'

export const dynamic = 'force-dynamic'

/**
 * The exhibition for the operator: the door switch and the edition settings.
 * The live statistics join this page as the build goes on.
 */
export default async function ExpoAdminPage() {
  const [open, editions] = await Promise.all([expoDoorOpen(), loadEditions()])
  const nextNumber = (editions[0]?.number ?? 0) + 1
  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <h1 className="text-2xl font-bold text-stone-900">{EXPO_TITLE}</h1>
      <p className="mt-1 text-stone-600">המהדורה הראשונה: 26-28 בינואר 2027.</p>
      <DoorSwitch initialOpen={open} />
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
