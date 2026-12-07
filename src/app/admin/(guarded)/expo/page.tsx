import { expoDoorOpen } from '@/lib/expo-server'
import { EXPO_TITLE } from '@/lib/expo'
import DoorSwitch from './DoorSwitch'

export const dynamic = 'force-dynamic'

/**
 * The exhibition for the operator. Today: the door switch. The edition
 * settings and the live statistics join this page as the build goes on.
 */
export default async function ExpoAdminPage() {
  const open = await expoDoorOpen()
  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <h1 className="text-2xl font-bold text-stone-900">{EXPO_TITLE}</h1>
      <p className="mt-1 text-stone-600">המהדורה הראשונה: 26-28 בינואר 2027.</p>
      <DoorSwitch initialOpen={open} />
    </main>
  )
}
