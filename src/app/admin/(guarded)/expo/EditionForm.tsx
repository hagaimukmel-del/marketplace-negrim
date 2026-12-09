'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { israelParts } from '@/lib/expo'

export interface EditionFormValue {
  id: string | null
  number: number
  theme: string
  opensAt: string | null
  closesAt: string | null
  supplierSignupDeadline: string | null
  standContentDeadline: string | null
}

const INPUT = 'mt-1 h-11 w-full rounded-lg border border-stone-300 bg-white px-3'

/**
 * Create or edit one edition. Times are Israeli. Saving the first edition is
 * what puts "תערוכה" in the suppliers' header, so they can build stands; the
 * carpenters' door is the separate switch above.
 */
export default function EditionForm({ initial }: { initial: EditionFormValue }) {
  const router = useRouter()
  const opens = initial.opensAt ? israelParts(initial.opensAt) : { date: '2027-01-26', time: '09:00' }
  const closes = initial.closesAt ? israelParts(initial.closesAt) : { date: '2027-01-28', time: '21:00' }
  const [form, setForm] = useState({
    number: String(initial.number),
    theme: initial.theme,
    opens_date: opens.date,
    opens_time: opens.time,
    closes_date: closes.date,
    closes_time: closes.time,
    supplier_signup_deadline: initial.supplierSignupDeadline ?? '',
    stand_content_deadline: initial.standContentDeadline ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((prev) => ({ ...prev, [key]: e.target.value }))

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!initial.id && !window.confirm('ליצור את המהדורה? הספקים יראו "תערוכה" בממשק שלהם ויוכלו לבנות ביתן. הנגריות לא יראו כלום עד שתפתח את הדלת.')) return
    setBusy(true)
    setMessage(null)
    try {
      const response = await fetch('/api/admin/expo/editions', {
        method: initial.id ? 'PATCH' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...form, id: initial.id ?? undefined }),
      })
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) throw new Error(data.error || 'השמירה נכשלה')
      setMessage({ ok: true, text: 'נשמר' })
      router.refresh()
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'השמירה נכשלה' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="mt-6 rounded-2xl border border-stone-200 bg-white p-5">
      <h2 className="text-lg font-bold text-stone-900">{initial.id ? `מהדורה ${initial.number}` : 'מהדורה חדשה'}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-stone-700">
          מספר מהדורה
          <input value={form.number} onChange={set('number')} inputMode="numeric" className={INPUT} />
        </label>
        <label className="block text-sm font-semibold text-stone-700">
          נושא
          <input value={form.theme} onChange={set('theme')} maxLength={120} placeholder="חזרת התערוכות לישראל" className={INPUT} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-sm font-semibold text-stone-700">
            פתיחה
            <input type="date" value={form.opens_date} onChange={set('opens_date')} className={INPUT} />
          </label>
          <label className="block text-sm font-semibold text-stone-700">
            שעה
            <input type="time" value={form.opens_time} onChange={set('opens_time')} className={INPUT} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-sm font-semibold text-stone-700">
            סגירה
            <input type="date" value={form.closes_date} onChange={set('closes_date')} className={INPUT} />
          </label>
          <label className="block text-sm font-semibold text-stone-700">
            שעה
            <input type="time" value={form.closes_time} onChange={set('closes_time')} className={INPUT} />
          </label>
        </div>
        <label className="block text-sm font-semibold text-stone-700">
          יעד הרשמת ספקים
          <input type="date" value={form.supplier_signup_deadline} onChange={set('supplier_signup_deadline')} className={INPUT} />
        </label>
        <label className="block text-sm font-semibold text-stone-700">
          יעד תוכן לביתנים
          <input type="date" value={form.stand_content_deadline} onChange={set('stand_content_deadline')} className={INPUT} />
        </label>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button type="submit" disabled={busy} className="h-11 rounded-lg bg-stone-900 px-5 font-semibold text-white disabled:opacity-50">
          {busy ? 'שומר…' : initial.id ? 'שמור שינויים' : 'צור מהדורה'}
        </button>
        {message && <p className={message.ok ? 'text-emerald-700' : 'text-red-700'}>{message.text}</p>}
      </div>
    </form>
  )
}
