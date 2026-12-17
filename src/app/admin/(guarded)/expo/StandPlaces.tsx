'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { ReadinessGap } from '@/lib/expo'

export interface AdminStand {
  id: string
  name: string
  hallNo: number | null
  boothNo: number | null
  ready: boolean
  /** Signed up at /expo/exhibit for the exhibition only. */
  expoOnly: boolean
  /** What the stand still needs before it shows. */
  gaps: ReadinessGap[]
}

const GAP_LABEL: Record<ReadinessGap, string> = { logo: 'לוגו', about: '"מי אנחנו"', item: 'מוצר ראשון' }

/** Every stand of the edition with its place. Places are given automatically; here one can be changed. */
export default function StandPlaces({ stands, notStarted = [] }: { stands: AdminStand[]; notStarted?: { id: string; name: string }[] }) {
  return (
    <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5">
      <h2 className="text-lg font-bold text-stone-900">ביתנים</h2>
      <p className="mt-1 text-stone-600">ספק מקבל אולם ומספר ביתן אוטומטית, כשהביתן שלו מוכן בפעם הראשונה. כאן אפשר להעביר אותו למקום פנוי.</p>
      {stands.length === 0 ? (
        <p className="mt-3 rounded-xl bg-stone-50 p-4 text-center text-stone-600">עוד אין ביתנים.</p>
      ) : (
        <ul className="mt-3 divide-y divide-stone-100">
          {stands.map((stand) => (
            <Row key={`${stand.id}-${stand.hallNo}-${stand.boothNo}`} stand={stand} />
          ))}
        </ul>
      )}
      {notStarted.length > 0 && (
        <div className="mt-4 rounded-xl bg-amber-50 p-4">
          <h3 className="font-bold text-amber-950">מציגים שאושרו ועוד לא התחילו ({notStarted.length})</h3>
          <p className="mt-0.5 text-sm text-amber-900">נרשמו לתערוכה בלבד ועוד לא הוסיפו מוצר לביתן.</p>
          <p className="mt-2 text-base text-amber-950">{notStarted.map((row) => row.name).join(' · ')}</p>
        </div>
      )}
    </section>
  )
}

function Row({ stand }: { stand: AdminStand }) {
  const router = useRouter()
  const [hall, setHall] = useState(String(stand.hallNo ?? ''))
  const [booth, setBooth] = useState(String(stand.boothNo ?? ''))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const changed = hall !== String(stand.hallNo ?? '') || booth !== String(stand.boothNo ?? '')

  async function move() {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/expo/stands', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: stand.id, hall_no: Number(hall), booth_no: Number(booth) }),
      })
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) throw new Error(data.error || 'השמירה נכשלה')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'השמירה נכשלה')
    } finally {
      setBusy(false)
    }
  }

  const field = 'tnum h-10 w-16 rounded-lg border border-stone-300 px-2 text-center'
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <Link href={`/app/expo/stands/${stand.id}`} className="min-w-0 flex-1 basis-48 font-bold text-stone-900 underline">
        {stand.name}
      </Link>
      {stand.expoOnly && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-900">רק תערוכה</span>}
      {stand.gaps.length > 0 && <span className="text-sm text-stone-600">חסר: {stand.gaps.map((gap) => GAP_LABEL[gap]).join(', ')}</span>}
      <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${stand.ready ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-600'}`}>{stand.ready ? 'מוכן' : 'בהכנה'}</span>
      <label className="flex items-center gap-1.5 text-sm text-stone-600">
        אולם <input value={hall} onChange={(e) => setHall(e.target.value)} inputMode="numeric" className={field} />
      </label>
      <label className="flex items-center gap-1.5 text-sm text-stone-600">
        ביתן <input value={booth} onChange={(e) => setBooth(e.target.value)} inputMode="numeric" className={field} />
      </label>
      <button type="button" onClick={move} disabled={!changed || busy} className="h-10 rounded-lg bg-stone-800 px-4 font-bold text-white disabled:opacity-40">
        {busy ? 'שומר...' : 'העברה'}
      </button>
      {error && (
        <p role="alert" className="m-0 w-full text-sm font-bold text-red-700">
          {error}
        </p>
      )}
    </li>
  )
}
