'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { TargetKey } from '@/lib/expo-survey'

/** The four goals of the 14-day test: where each stands, and the goal itself, editable. */
export default function TargetsEditor({ rows }: { rows: { key: TargetKey; label: string; target: number; current: number }[] }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [values, setValues] = useState<Record<string, string>>(Object.fromEntries(rows.map((row) => [row.key, String(row.target)])))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save() {
    const parsed: Record<string, number> = {}
    for (const row of rows) {
      const value = Number(values[row.key])
      if (!Number.isInteger(value) || value < 0) {
        setError('יעד צריך להיות מספר שלם')
        return
      }
      parsed[row.key] = value
    }
    setSaving(true)
    setError(null)
    const response = await fetch('/api/admin/expo-survey', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'targets', values: parsed }),
    })
    setSaving(false)
    if (!response.ok) {
      setError('לא נשמר')
      return
    }
    setEditing(false)
    router.refresh()
  }

  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4">
      <div className="flex items-center gap-3">
        <h2 className="font-bold text-stone-900">יעדי הניסוי (14 יום)</h2>
        <span className="text-sm text-stone-500">יעדי ניסוי, לא נתוני שוק. השגת יעד לא פותחת שום דבר.</span>
        <button type="button" onClick={() => (editing ? save() : setEditing(true))} disabled={saving} className="ms-auto rounded-lg border border-stone-300 px-3 py-1 text-sm font-semibold">
          {editing ? (saving ? 'שומר…' : 'שמירה') : 'עריכת יעדים'}
        </button>
      </div>
      {error && <p className="mt-2 text-sm font-semibold text-red-700">{error}</p>}
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {rows.map((row) => {
          const done = row.target > 0 && row.current >= row.target
          return (
            <div key={row.key} className={`rounded-lg border p-3 ${done ? 'border-emerald-300 bg-emerald-50' : 'border-stone-200'}`}>
              <div className="text-sm text-stone-600">{row.label}</div>
              <div className="tnum mt-1 text-2xl font-bold text-stone-900">
                {row.current}
                <span className="text-base font-semibold text-stone-500"> / </span>
                {editing ? (
                  <input
                    type="number"
                    min={0}
                    value={values[row.key]}
                    onChange={(event) => setValues({ ...values, [row.key]: event.target.value })}
                    className="w-20 rounded border border-stone-300 px-1.5 text-lg"
                    aria-label={`יעד: ${row.label}`}
                  />
                ) : (
                  <span className="text-base font-semibold text-stone-500">{row.target}</span>
                )}
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-stone-100">
                <div className={`h-1.5 rounded-full ${done ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${Math.min(100, row.target ? (row.current / row.target) * 100 : 0)}%` }} />
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
