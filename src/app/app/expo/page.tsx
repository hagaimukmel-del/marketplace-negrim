import { notFound } from 'next/navigation'
import { isAdmin } from '@/lib/admin-auth'
import { expoEnabled } from '@/lib/expo-server'
import { EXPO_HALLS, EXPO_TITLE } from '@/lib/expo'

export const dynamic = 'force-dynamic'

export const metadata = { title: `${EXPO_TITLE} — שוק הנגרים` }

/**
 * The exhibition's entry. Week 1 of the build: a placeholder behind
 * EXPO_ENABLED. Until the flag is on, only the operator can open it (to follow
 * the build); everyone else gets a 404, and no menu links here yet.
 */
export default async function ExpoPage() {
  if (!expoEnabled() && !(await isAdmin())) notFound()

  return (
    <main dir="rtl" className="mx-auto max-w-3xl px-4 py-10">
      <p className="text-sm font-bold text-amber-700">בבנייה · נראה רק לאדמין עד שהמתג נדלק</p>
      <h1 className="mt-2 text-3xl font-extrabold">{EXPO_TITLE}</h1>
      <p className="mt-2 text-zinc-600">המהדורה הראשונה: 26-28 בינואר 2027. נושא: חזרת התערוכות לישראל.</p>
      <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {EXPO_HALLS.map((hall) => (
          <li key={hall.key} className="rounded-xl border border-zinc-200 bg-white p-4 font-bold">
            {hall.name}
          </li>
        ))}
      </ul>
    </main>
  )
}
