'use client'

import { useState } from 'react'
import Link from 'next/link'

/**
 * One button that shows or hides the exhibition's door in the carpenters'
 * menu (owner, 2026-12-07). Closing it also closes /app/expo to carpentries.
 */
export default function DoorSwitch({ initialOpen }: { initialOpen: boolean }) {
  const [open, setOpen] = useState(initialOpen)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function flip() {
    const next = !open
    if (next && !window.confirm('לפתוח את דלת התערוכה? כל הנגריות יראו אותה בתפריט.')) return
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/expo/door', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ open: next }),
      })
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) throw new Error(data.error || 'השמירה נכשלה')
      setOpen(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'השמירה נכשלה')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex-1">
          <h2 className="text-lg font-bold text-stone-900">דלת התערוכה בתפריט של הנגריות</h2>
          <p className="mt-1 text-stone-600">
            {open
              ? 'הדלת פתוחה: הנגריות רואות את התערוכה בתפריט ויכולות להיכנס.'
              : 'הדלת סגורה: אין קישור בתפריט, והתערוכה סגורה לנגריות. אתה עדיין יכול להיכנס ולבדוק.'}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-sm font-bold ${open ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-600'}`}
        >
          {open ? 'פתוחה' : 'סגורה'}
        </span>
        <button
          type="button"
          onClick={flip}
          disabled={busy}
          className={`h-11 rounded-xl px-5 font-bold text-white disabled:opacity-60 ${open ? 'bg-stone-700 hover:bg-stone-800' : 'bg-emerald-700 hover:bg-emerald-800'}`}
        >
          {busy ? 'שומר...' : open ? 'סגור את הדלת' : 'פתח את הדלת'}
        </button>
      </div>
      {error && <p className="mt-3 text-sm font-medium text-red-700">{error}</p>}
      <Link href="/app/expo" className="mt-4 inline-block text-sm font-medium text-emerald-800 underline">
        לתערוכה, כמו שנגרייה תראה אותה
      </Link>
    </section>
  )
}
