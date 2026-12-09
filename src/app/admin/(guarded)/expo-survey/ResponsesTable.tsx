'use client'

import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import {
  ANSWER_SHORT,
  AUDIENCE_LABEL,
  INTERESTS,
  REASONS,
  STATUSES,
  SUPPLIER_FIELDS,
  channelLabel,
  hasContact,
  labelOf,
  toCsv,
  type ResponseRow,
  type SurveyStatus,
} from '@/lib/expo-survey'

function when(iso: string): string {
  return new Date(iso).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function topic(row: ResponseRow): string {
  if (row.audience === 'supplier') return labelOf(SUPPLIER_FIELDS, row.field)
  return row.interests.map((key) => labelOf(INTERESTS, key)).join(', ')
}

function comments(row: ResponseRow): string {
  const reasons = row.reasons.map((key) => labelOf(REASONS[row.audience], key))
  return [reasons.join(', '), row.reason_other, row.wants_to_show, row.notes].filter(Boolean).join(' · ')
}

function source(row: ResponseRow): string {
  const base = channelLabel(row.utm_source, row.utm_medium)
  return [base, row.utm_campaign, row.utm_content].filter(Boolean).join(' · ')
}

/**
 * Everyone who answered, newest first. By default only those who left a phone
 * or an email: the list the operator works through. Status and note save on
 * change. The CSV is what is filtered on screen, with a BOM for Excel.
 */
export default function ResponsesTable({ rows }: { rows: ResponseRow[] }) {
  const [items, setItems] = useState(rows)
  const [audience, setAudience] = useState<'all' | 'supplier' | 'carpenter'>('all')
  const [answer, setAnswer] = useState<'all' | 'yes' | 'maybe' | 'no'>('all')
  const [status, setStatus] = useState<'all' | SurveyStatus>('all')
  const [channel, setChannel] = useState('all')
  const [contactOnly, setContactOnly] = useState(true)
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)

  const channels = useMemo(() => [...new Set(rows.map((row) => channelLabel(row.utm_source, row.utm_medium)))].sort(), [rows])

  const shown = items.filter((row) => {
    if (audience !== 'all' && row.audience !== audience) return false
    if (answer !== 'all' && row.answer !== answer) return false
    if (status !== 'all' && row.status !== status) return false
    if (channel !== 'all' && channelLabel(row.utm_source, row.utm_medium) !== channel) return false
    if (contactOnly && !hasContact(row)) return false
    const q = query.trim().toLowerCase()
    if (q) {
      const hay = [row.contact_name, row.business_name, row.phone, row.email].filter(Boolean).join(' ').toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  async function save(id: string, body: Record<string, unknown>, patch: Partial<ResponseRow>) {
    setError(null)
    const before = items
    setItems(items.map((row) => (row.id === id ? { ...row, ...patch } : row)))
    const response = await fetch('/api/admin/expo-survey', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, ...body }) })
    if (!response.ok) {
      setItems(before)
      setError('השינוי לא נשמר. נסו שוב.')
    }
  }

  function exportCsv() {
    const header = ['תאריך ושעה', 'סוג', 'שם', 'שם העסק', 'טלפון', 'מייל', 'תחום פעילות או עניין', 'תשובה', 'הערות', 'מקור הגעה', 'הסכמה ליצירת קשר', 'מועד ההסכמה', 'סטטוס טיפול', 'הערת מנהל', 'צפה בדף ההסבר']
    const body = shown.map((row) => [
      when(row.updated_at),
      AUDIENCE_LABEL[row.audience],
      row.contact_name,
      row.business_name,
      row.phone,
      row.email,
      topic(row),
      ANSWER_SHORT[row.answer],
      comments(row),
      source(row),
      row.consent_at ? 'כן' : 'לא',
      row.consent_at ? when(row.consent_at) : '',
      labelOf(STATUSES, row.status),
      row.admin_note,
      row.saw_about ? 'כן' : 'לא',
    ])
    const blob = new Blob([toCsv(header, body)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `expo-survey-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const select = 'rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm'

  return (
    <section className="rounded-xl border border-stone-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 p-4">
        <h2 className="me-2 font-bold text-stone-900">מתעניינים</h2>
        <select className={select} value={audience} onChange={(event) => setAudience(event.target.value as typeof audience)} aria-label="סוג">
          <option value="all">נגרים וספקים</option>
          <option value="supplier">ספקים</option>
          <option value="carpenter">נגרים</option>
        </select>
        <select className={select} value={answer} onChange={(event) => setAnswer(event.target.value as typeof answer)} aria-label="תשובה">
          <option value="all">כל התשובות</option>
          <option value="yes">כן</option>
          <option value="maybe">אולי</option>
          <option value="no">לא</option>
        </select>
        <select className={select} value={status} onChange={(event) => setStatus(event.target.value as typeof status)} aria-label="סטטוס">
          <option value="all">כל הסטטוסים</option>
          {STATUSES.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <select className={select} value={channel} onChange={(event) => setChannel(event.target.value)} aria-label="מקור">
          <option value="all">כל המקורות</option>
          {channels.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <input className={`${select} w-48`} placeholder="חיפוש שם, עסק, טלפון, מייל" value={query} onChange={(event) => setQuery(event.target.value)} />
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={contactOnly} onChange={(event) => setContactOnly(event.target.checked)} />
          רק עם פרטי קשר
        </label>
        <button type="button" onClick={exportCsv} className="ms-auto inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-sm font-semibold text-white">
          <Download size={15} />
          ייצוא CSV ({shown.length})
        </button>
      </div>
      {error && <p className="px-4 pb-2 text-sm font-semibold text-red-700">{error}</p>}

      {shown.length === 0 ? (
        <p className="px-4 pb-4 text-base text-stone-500">אין תגובות שמתאימות לסינון.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-stone-50 text-stone-500">
                {['תאריך', 'סוג', 'שם', 'עסק', 'טלפון', 'מייל', 'תחום / עניין', 'תשובה', 'הערות', 'מקור', 'הסכמה', 'סטטוס', 'הערת מנהל'].map((label) => (
                  <th key={label} className="px-2.5 py-2 text-start font-semibold whitespace-nowrap">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.id} className="border-t border-stone-100 align-top">
                  <td className="tnum px-2.5 py-2 whitespace-nowrap">{when(row.updated_at)}</td>
                  <td className="px-2.5 py-2">{AUDIENCE_LABEL[row.audience]}</td>
                  <td className="px-2.5 py-2">{row.contact_name}</td>
                  <td className="px-2.5 py-2">{row.business_name}</td>
                  <td className="tnum px-2.5 py-2 whitespace-nowrap" dir="ltr">
                    {row.phone && <a href={`tel:${row.phone}`}>{row.phone}</a>}
                  </td>
                  <td className="px-2.5 py-2" dir="ltr">
                    {row.email && <a href={`mailto:${row.email}`}>{row.email}</a>}
                  </td>
                  <td className="max-w-48 px-2.5 py-2">{topic(row)}</td>
                  <td className="px-2.5 py-2 font-semibold whitespace-nowrap">
                    {ANSWER_SHORT[row.answer]}
                    {row.saw_about && <span className="ms-1 text-xs font-normal text-stone-500">(אחרי הסבר)</span>}
                  </td>
                  <td className="max-w-56 px-2.5 py-2">{comments(row)}</td>
                  <td className="px-2.5 py-2" dir="auto">{source(row)}</td>
                  <td className="px-2.5 py-2 whitespace-nowrap">{row.consent_at ? 'כן' : <span className="text-red-700">לא</span>}</td>
                  <td className="px-2.5 py-2">
                    <select
                      className={select}
                      value={row.status}
                      onChange={(event) => save(row.id, { action: 'status', status: event.target.value }, { status: event.target.value as SurveyStatus })}
                      aria-label="סטטוס טיפול"
                    >
                      {STATUSES.map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2.5 py-2">
                    <input
                      className={`${select} w-40`}
                      defaultValue={row.admin_note ?? ''}
                      maxLength={1000}
                      aria-label="הערת מנהל"
                      onBlur={(event) => {
                        const note = event.target.value.trim()
                        if (note !== (row.admin_note ?? '')) void save(row.id, { action: 'note', note }, { admin_note: note || null })
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
