import { notFound } from 'next/navigation'
import { isAdmin } from '@/lib/admin-auth'
import { expoDoorOpen } from '@/lib/expo-server'
import { EXPO_HALLS, EXPO_TITLE } from '@/lib/expo'

export const dynamic = 'force-dynamic'

export const metadata = { title: `${EXPO_TITLE} — שוק הנגרים` }

/**
 * The exhibition's entry, a placeholder while it is built. Open only while
 * the operator has opened the door in /admin/expo; otherwise a 404 for
 * everyone but the operator, who follows the build here.
 */
export default async function ExpoPage() {
  const [open, admin] = await Promise.all([expoDoorOpen(), isAdmin()])
  if (!open && !admin) notFound()

  return (
    <main dir="rtl" className="mx-auto max-w-3xl px-4 py-10">
      <p className="text-sm font-bold text-amber-700">בבנייה · נגריות רואות את הדף רק כשהדלת פתוחה</p>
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
