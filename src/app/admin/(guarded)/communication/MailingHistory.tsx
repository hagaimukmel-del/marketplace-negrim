'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { History, RotateCcw } from 'lucide-react'
import type { MailingRecipientRow, MailingSummary } from '@/lib/admin-mail'
import { AUDIENCE_LABEL } from './AdminMailing'

function when(value: string | null): string {
  if (!value) return ''
  return new Date(value).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

const LABEL_TONE: Record<string, string> = {
  'נפתח (בערך)': 'bg-emerald-700 text-white',
  נמסר: 'bg-emerald-100 text-emerald-800',
  נשלח: 'bg-sky-100 text-sky-800',
  ממתין: 'bg-stone-100 text-stone-700',
  חזר: 'bg-red-100 text-red-800',
  נכשל: 'bg-red-100 text-red-800',
}

function Chip({ label, value, tone }: { label: string; value: number; tone: string }) {
  if (!value) return null
  return (
    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-sm font-semibold ${tone}`}>
      {label} <span className="tnum">{value}</span>
    </span>
  )
}

/** The latest mailings: how each one went, and who got what. */
export default function MailingHistory({ mailings }: { mailings: MailingSummary[] }) {
  const router = useRouter()
  const [open, setOpen] = useState<string | null>(null)
  const [rows, setRows] = useState<MailingRecipientRow[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const toggle = async (id: string) => {
    if (open === id) {
      setOpen(null)
      return
    }
    setOpen(id)
    setRows(null)
    setMessage(null)
    try {
      const response = await fetch(`/api/admin/mail?mailing=${id}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'לא הצלחתי לטעון')
      setRows(data.recipients)
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'לא הצלחתי לטעון' })
    }
  }

  const retry = async (id: string) => {
    setBusy(true)
    setMessage(null)
    try {
      const response = await fetch('/api/admin/mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'retry', mailing: id }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'הפעולה נכשלה')
      setMessage({ ok: true, text: data.retried ? `נשלחו שוב ${data.retried}. ${data.waiting ? `${data.waiting} עוד ממתינים.` : ''}` : 'אין מיילים שנכשלו' })
      setOpen(null)
      router.refresh()
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'הפעולה נכשלה' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-2">
      <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
        <History size={16} className="text-stone-500" />
        הפצות אחרונות
      </h2>
      <p className="text-sm text-stone-500">
        &quot;נמסר&quot; הוא המדד האמין. &quot;נפתח&quot; מופיע רק כשמעקב הפתיחה פעיל ב-Resend, והוא בערך. מייל ש&quot;חזר&quot; לא נשלח שוב: הכתובת לא קיימת או חוסמת.
      </p>
      {message && (
        <p role="status" className={`rounded-lg p-3 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
          {message.text}
        </p>
      )}
      {mailings.length === 0 ? (
        <p className="rounded-xl bg-white p-4 text-sm text-stone-600">עוד אין הפצות בהיסטוריה.</p>
      ) : (
        <ul className="space-y-2">
          {mailings.map((mailing) => (
            <li key={mailing.id} className="rounded-xl border border-stone-200 bg-white p-3">
              <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                <button type="button" onClick={() => toggle(mailing.id)} className="min-w-0 flex-1 text-start">
                  <div className="font-semibold text-stone-900">{mailing.subject}</div>
                  <div className="text-sm text-stone-500">
                    <span className="tnum">{when(mailing.createdAt)}</span> · {AUDIENCE_LABEL[mailing.audience]} · <span className="tnum">{mailing.recipients}</span> נמענים
                  </div>
                </button>
                <div className="flex flex-wrap gap-1.5">
                  <Chip label="נפתח" value={mailing.tally.opened} tone="bg-emerald-700 text-white" />
                  <Chip label="נמסר" value={mailing.tally.delivered} tone="bg-emerald-100 text-emerald-800" />
                  <Chip label="נשלח" value={mailing.tally.sent} tone="bg-sky-100 text-sky-800" />
                  <Chip label="ממתין" value={mailing.tally.waiting} tone="bg-stone-100 text-stone-700" />
                  <Chip label="חזר" value={mailing.tally.bounced} tone="bg-red-100 text-red-800" />
                  <Chip label="נכשל" value={mailing.tally.failed} tone="bg-red-100 text-red-800" />
                </div>
                {mailing.tally.failed > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => retry(mailing.id)}
                    className="flex h-8 items-center gap-1 rounded-lg border border-stone-300 px-2 text-sm font-semibold text-stone-700 disabled:opacity-50"
                  >
                    <RotateCcw size={13} /> שלח שוב לנכשלים
                  </button>
                )}
              </div>
              {open === mailing.id && (
                <div className="mt-3 max-h-96 overflow-auto rounded-lg border border-stone-100">
                  {rows === null ? (
                    <p className="p-3 text-sm text-stone-500">טוען…</p>
                  ) : (
                    <table className="w-full text-sm">
                      <tbody>
                        {rows.map((row, index) => (
                          <tr key={`${row.email}-${index}`} className="border-t border-stone-100 first:border-t-0 align-top">
                            <td className="px-3 py-1.5 text-stone-700" dir="ltr">{row.email}</td>
                            <td className="px-3 py-1.5">
                              <span className={`whitespace-nowrap rounded-full px-2 py-0.5 font-semibold ${LABEL_TONE[row.label] ?? 'bg-stone-100 text-stone-700'}`}>{row.label}</span>
                              {row.error && <div className="mt-1 text-red-700">{row.error}</div>}
                            </td>
                            <td className="tnum whitespace-nowrap px-3 py-1.5 text-stone-500">{when(row.openedAt ?? row.sentAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
