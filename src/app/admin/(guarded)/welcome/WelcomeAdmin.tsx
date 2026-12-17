'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, Pencil, RotateCcw, Send, SkipForward, Sparkles } from 'lucide-react'
import { BODY_MAX, SUBJECT_MAX } from '@/lib/admin-mail-rules'
import {
  BUSINESS_PLACEHOLDER,
  DEFAULT_WELCOME,
  WELCOME_STATUS_LABEL,
  fillWelcome,
  type WelcomeSide,
  type WelcomeStatus,
  type WelcomeTemplate,
} from '@/lib/welcome-rules'
import type { WelcomeBoard, WelcomeRecipient } from '@/lib/welcome'

const SIDE_LABEL: Record<WelcomeSide, string> = { carpenter: 'נגרייה', supplier: 'ספק' }

const STATUS_TONE: Record<WelcomeStatus, string> = {
  waiting: 'bg-amber-100 text-amber-900',
  queued: 'bg-stone-100 text-stone-700',
  sent: 'bg-sky-100 text-sky-800',
  delivered: 'bg-emerald-100 text-emerald-800',
  opened: 'bg-emerald-700 text-white',
  bounced: 'bg-red-100 text-red-800',
  failed: 'bg-red-100 text-red-800',
  skipped: 'bg-stone-200 text-stone-600',
}

type Tab = 'waiting' | 'sent' | 'skipped' | 'templates'
type SideFilter = 'all' | WelcomeSide

const SIDES: WelcomeSide[] = ['carpenter', 'supplier']

function sameTemplate(a: WelcomeTemplate, b: WelcomeTemplate): boolean {
  return a.subject === b.subject && a.body === b.body
}

function day(value: string | null): string {
  if (!value) return ''
  return new Date(value).toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: '2-digit' })
}

function keyOf(recipient: Pick<WelcomeRecipient, 'side' | 'id'>): string {
  return `${recipient.side}:${recipient.id}`
}

async function post(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const response = await fetch('/api/admin/welcome', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'הפעולה נכשלה')
  return data
}

function Preview({ subject, html }: { subject: string; html: string }) {
  return (
    <div className="space-y-2">
      <p className="text-sm text-stone-600">
        נושא: <span className="font-semibold text-stone-900">{subject}</span>
      </p>
      <iframe title="תצוגה מקדימה" srcDoc={html} sandbox="" className="h-[28rem] w-full rounded-lg border border-stone-200 bg-white" />
    </div>
  )
}

function DraftFields({
  draft,
  onChange,
}: {
  draft: WelcomeTemplate
  onChange: (draft: WelcomeTemplate) => void
}) {
  return (
    <div className="space-y-2">
      <input
        value={draft.subject}
        onChange={(event) => onChange({ ...draft, subject: event.target.value })}
        maxLength={SUBJECT_MAX}
        placeholder="נושא"
        className="h-10 w-full rounded-lg border border-stone-300 px-3 text-base"
      />
      <textarea
        value={draft.body}
        onChange={(event) => onChange({ ...draft, body: event.target.value })}
        maxLength={BODY_MAX}
        rows={9}
        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base"
      />
      <p className="text-sm text-stone-500">
        &quot;שלום &lt;שם איש הקשר&gt;,&quot; נוסף לבד בראש המייל. {BUSINESS_PLACEHOLDER} מוחלף בשם העסק. שורה ריקה מתחילה פסקה חדשה.
      </p>
    </div>
  )
}

/** One waiting person: preview, own text, send, skip. */
function WaitingRow({
  recipient,
  template,
  checked,
  onCheck,
  busy,
  sendLocked,
  run,
}: {
  recipient: WelcomeRecipient
  template: WelcomeTemplate
  checked: boolean
  onCheck: (checked: boolean) => void
  busy: boolean
  /** A template has unsaved changes: sending now would send the saved text, not what is on screen. */
  sendLocked: boolean
  run: (work: () => Promise<string>) => void
}) {
  const [open, setOpen] = useState<'preview' | 'edit' | null>(null)
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null)
  // Editing starts from what this person would get now: their own text, or the template with their name in.
  const [draft, setDraft] = useState<WelcomeTemplate>(recipient.edited ?? fillWelcome(template, recipient.name))
  const target = { side: recipient.side, id: recipient.id }

  const showPreview = () => {
    if (open === 'preview') return setOpen(null)
    setOpen('preview')
    run(async () => {
      const data = await post({ action: 'preview', target })
      setPreview({ subject: String(data.subject), html: String(data.html) })
      return ''
    })
  }

  return (
    <li className="rounded-xl border border-stone-200 bg-white p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <input type="checkbox" checked={checked} onChange={(event) => onCheck(event.target.checked)} aria-label={`סמן את ${recipient.name}`} className="h-4 w-4" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-stone-900">{recipient.name}</span>
            <span className="rounded-full bg-stone-100 px-2 text-sm text-stone-600">{SIDE_LABEL[recipient.side]}</span>
            {recipient.side === 'carpenter' && recipient.source !== 'self' && (
              <span className="rounded-full bg-stone-100 px-2 text-sm text-stone-600">יובא מהרשימה</span>
            )}
            {recipient.edited && <span className="rounded-full bg-sky-100 px-2 text-sm text-sky-800">נוסח אישי</span>}
          </div>
          <div className="text-sm text-stone-500">
            <span dir="ltr">{recipient.email}</span> · <span className="tnum">{day(recipient.joinedAt)}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={showPreview} className="flex h-9 items-center gap-1 rounded-lg border border-stone-300 px-3 text-sm font-semibold text-stone-700">
            <Eye size={14} /> תצוגה
          </button>
          <button
            type="button"
            onClick={() => setOpen(open === 'edit' ? null : 'edit')}
            className="flex h-9 items-center gap-1 rounded-lg border border-stone-300 px-3 text-sm font-semibold text-stone-700"
          >
            <Pencil size={14} /> ערוך
          </button>
          <button
            type="button"
            disabled={busy || sendLocked}
            onClick={() =>
              run(async () => {
                const data = await post({ action: 'send', targets: [target] })
                const refused = (data.refused as { reason: string }[] | undefined) ?? []
                return refused.length ? `לא נשלח: ${refused[0].reason}` : `נשלח ל${recipient.name}`
              })
            }
            className="flex h-9 items-center gap-1 rounded-lg bg-emerald-700 px-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            <Send size={14} /> אשר ושלח
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(async () => (await post({ action: 'skip', targets: [target] }), `${recipient.name}: דולג`))}
            className="flex h-9 items-center gap-1 rounded-lg border border-stone-300 px-3 text-sm font-semibold text-stone-700 disabled:opacity-50"
          >
            <SkipForward size={14} /> דלג
          </button>
        </div>
      </div>

      {open === 'preview' && preview && <div className="mt-3"><Preview {...preview} /></div>}

      {open === 'edit' && (
        <EditOwn
          recipient={recipient}
          draft={draft}
          setDraft={setDraft}
          onReset={() => setDraft(fillWelcome(template, recipient.name))}
          busy={busy}
          run={run}
          onDone={() => setOpen(null)}
        />
      )}
    </li>
  )
}

function EditOwn({
  recipient,
  draft,
  setDraft,
  onReset,
  busy,
  run,
  onDone,
}: {
  recipient: WelcomeRecipient
  draft: WelcomeTemplate
  setDraft: (draft: WelcomeTemplate) => void
  onReset: () => void
  busy: boolean
  run: (work: () => Promise<string>) => void
  onDone: () => void
}) {
  const target = { side: recipient.side, id: recipient.id }
  const value = draft
  return (
    <div className="mt-3 space-y-2 rounded-lg bg-stone-50 p-3">
      <p className="text-sm text-stone-600">נוסח רק ל{recipient.name}. שאר הנמענים מקבלים את התבנית.</p>
      <DraftFields draft={value} onChange={setDraft} />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || !value.subject.trim() || !value.body.trim()}
          onClick={() =>
            run(async () => {
              await post({ action: 'edit', target, subject: value.subject, body: value.body })
              onDone()
              return 'הנוסח נשמר'
            })
          }
          className="h-9 rounded-lg bg-stone-900 px-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          שמור נוסח
        </button>
        {recipient.edited && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await post({ action: 'edit', target, reset: true })
                onReset()
                onDone()
                return 'חזר לתבנית'
              })
            }
            className="h-9 rounded-lg border border-stone-300 px-3 text-sm font-semibold text-stone-700"
          >
            חזור לתבנית
          </button>
        )}
      </div>
    </div>
  )
}

function TemplateEditor({
  side,
  draft,
  setDraft,
  dirty,
  customised,
  busy,
  run,
}: {
  side: WelcomeSide
  /** Kept by the page, so leaving the tab does not throw the changes away. */
  draft: WelcomeTemplate
  setDraft: (draft: WelcomeTemplate) => void
  /** The text on screen differs from the saved one. */
  dirty: boolean
  customised: boolean
  busy: boolean
  run: (work: () => Promise<string>) => void
}) {
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null)
  return (
    <section className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
      <h2 className="text-base font-bold text-stone-900">
        תבנית ל{side === 'carpenter' ? 'נגריות' : 'ספקים'} {customised ? '' : '(ברירת המחדל)'}
      </h2>
      <DraftFields draft={draft} onChange={setDraft} />
      {dirty && (
        <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900">
          יש כאן שינויים שלא נשמרו. עד שלוחצים &quot;שמור תבנית&quot;, המיילים יוצאים בנוסח הקודם.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const data = await post({ action: 'preview', ...draft })
              setPreview({ subject: String(data.subject), html: String(data.html) })
              return ''
            })
          }
          className="flex h-9 items-center gap-1 rounded-lg border border-stone-300 px-3 text-sm font-semibold text-stone-700"
        >
          <Eye size={14} /> תצוגה
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => run(async () => (await post({ action: 'template', side, ...draft }), 'התבנית נשמרה'))}
          className={`h-9 rounded-lg px-3 text-sm font-semibold text-white disabled:opacity-50 ${dirty ? 'bg-emerald-700' : 'bg-stone-900'}`}
        >
          שמור תבנית
        </button>
        {customised && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await post({ action: 'template', side, reset: true })
                setDraft(DEFAULT_WELCOME[side])
                return 'חזר לנוסח ברירת המחדל'
              })
            }
            className="flex h-9 items-center gap-1 rounded-lg border border-stone-300 px-3 text-sm font-semibold text-stone-700"
          >
            <RotateCcw size={14} /> ברירת מחדל
          </button>
        )}
      </div>
      {preview && <Preview {...preview} />}
    </section>
  )
}

export default function WelcomeAdmin({ board }: { board: WelcomeBoard }) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('waiting')
  const [sideFilter, setSideFilter] = useState<SideFilter>('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  // The template texts being edited live here, not in the editor: the editor
  // unmounts when another tab opens, and its unsaved changes used to vanish
  // silently, so a send went out in the old saved text (2026-12-17).
  const [templateDrafts, setTemplateDrafts] = useState<Record<WelcomeSide, WelcomeTemplate>>(board.templates)
  const unsaved = SIDES.filter((side) => !sameTemplate(templateDrafts[side], board.templates[side]))
  const sendLocked = unsaved.length > 0

  useEffect(() => {
    if (!sendLocked) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [sendLocked])

  const run = (work: () => Promise<string>) => {
    setBusy(true)
    setMessage(null)
    work()
      .then((text) => {
        if (text) setMessage({ ok: true, text })
        router.refresh()
      })
      .catch((err: unknown) => setMessage({ ok: false, text: err instanceof Error ? err.message : 'הפעולה נכשלה' }))
      .finally(() => setBusy(false))
  }

  const saveUnsaved = () =>
    run(async () => {
      for (const side of unsaved) await post({ action: 'template', side, ...templateDrafts[side] })
      return 'התבנית נשמרה. מעכשיו זה הנוסח שיישלח.'
    })

  const visible = useMemo(
    () => board.recipients.filter((recipient) => sideFilter === 'all' || recipient.side === sideFilter),
    [board.recipients, sideFilter]
  )
  const waiting = visible.filter((recipient) => recipient.status === 'waiting')
  const skipped = visible.filter((recipient) => recipient.status === 'skipped')
  const sent = visible.filter((recipient) => recipient.status !== 'waiting' && recipient.status !== 'skipped')
  const chosen = waiting.filter((recipient) => selected.has(keyOf(recipient)))

  const counts = sent.reduce<Partial<Record<WelcomeStatus, number>>>((acc, recipient) => {
    acc[recipient.status] = (acc[recipient.status] ?? 0) + 1
    return acc
  }, {})

  if (!board.available) {
    return (
      <p className="rounded-xl bg-amber-50 p-4 text-amber-900">
        טבלאות &quot;ברוכים הבאים&quot; עוד לא קיימות במסד הנתונים הזה. צריך להחיל את המיגרציה 20261205120000_welcome_messages.
      </p>
    )
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'waiting', label: `ממתינים לאישור (${waiting.length})` },
    { key: 'sent', label: `נשלחו (${sent.length})` },
    { key: 'skipped', label: `דולגו (${skipped.length})` },
    { key: 'templates', label: 'התבניות' },
  ]

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-xl font-bold text-stone-900">
          <Sparkles size={18} className="text-emerald-700" />
          ברוכים הבאים
        </h1>
        <p className="text-stone-600">
          כל נגרייה פעילה וכל ספק מאושר עם מייל מופיעים כאן עד שמחליטים: לשלוח או לדלג. המייל נשלח רק אחרי אישור, ותשובות מגיעות ל-nagarim.b2b@gmail.com. מייל אישור הכתובת שנגרייה מקבלת בהרשמה ממשיך לצאת לבד, בנפרד.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              setTab(item.key)
              setConfirming(false)
            }}
            className={`h-9 rounded-lg border px-3 text-sm font-semibold ${tab === item.key ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 bg-white text-stone-700'}`}
          >
            {item.label}
          </button>
        ))}
        {tab !== 'templates' && (
          <select
            value={sideFilter}
            onChange={(event) => {
              setSideFilter(event.target.value as SideFilter)
              setSelected(new Set())
              setConfirming(false)
            }}
            className="h-9 rounded-lg border border-stone-300 bg-white px-2 text-sm"
            aria-label="סינון לפי צד"
          >
            <option value="all">נגריות וספקים</option>
            <option value="carpenter">רק נגריות</option>
            <option value="supplier">רק ספקים</option>
          </select>
        )}
      </div>

      {sendLocked && tab !== 'templates' && (
        <div role="alert" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">
            שינית את התבנית ל{unsaved.map((side) => (side === 'carpenter' ? 'נגריות' : 'ספקים')).join(' ול')} ולא שמרת. השליחה חסומה עד שתחליט, כדי שלא יצא הנוסח הקודם.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={saveUnsaved} className="h-9 rounded-lg bg-emerald-700 px-3 font-semibold text-white disabled:opacity-50">
              שמור את השינויים
            </button>
            <button type="button" onClick={() => setTab('templates')} className="h-9 rounded-lg border border-amber-400 px-3 font-semibold">
              חזור לתבנית
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setTemplateDrafts(board.templates)}
              className="h-9 rounded-lg border border-amber-400 px-3 font-semibold"
            >
              בטל את השינויים
            </button>
          </div>
        </div>
      )}

      {message && (
        <p role="status" className={`rounded-lg p-3 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
          {message.text}
        </p>
      )}

      {tab === 'waiting' && (
        <section className="space-y-3">
          {waiting.length === 0 ? (
            <p className="rounded-xl bg-white p-4 text-stone-600">אין אף אחד שממתין. נרשם חדש יופיע כאן לבד.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3">
                <label className="flex items-center gap-2 text-sm text-stone-700">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={chosen.length === waiting.length}
                    onChange={(event) => {
                      setSelected(event.target.checked ? new Set(waiting.map(keyOf)) : new Set())
                      setConfirming(false)
                    }}
                  />
                  סמן הכול
                </label>
                {chosen.length > 0 && !confirming && (
                  <>
                    <button
                      type="button"
                      disabled={busy || sendLocked}
                      onClick={() => setConfirming(true)}
                      className="flex h-9 items-center gap-1 rounded-lg bg-emerald-700 px-3 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      <Send size={14} /> אשר ושלח למסומנים ({chosen.length})
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          const data = await post({ action: 'skip', targets: chosen.map(({ side, id }) => ({ side, id })) })
                          setSelected(new Set())
                          return `דולגו ${String(data.skipped)}`
                        })
                      }
                      className="flex h-9 items-center gap-1 rounded-lg border border-stone-300 px-3 text-sm font-semibold text-stone-700 disabled:opacity-50"
                    >
                      <SkipForward size={14} /> דלג על המסומנים
                    </button>
                  </>
                )}
                {confirming && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-stone-800">
                      לשלוח את מייל ברוכים הבאים ל-<span className="tnum font-bold">{chosen.length}</span>?
                    </span>
                    <button
                      type="button"
                      disabled={busy || sendLocked}
                      onClick={() =>
                        run(async () => {
                          const data = await post({ action: 'send', targets: chosen.map(({ side, id }) => ({ side, id })) })
                          setSelected(new Set())
                          setConfirming(false)
                          const queued = Number(data.queued ?? 0)
                          const done = Number(data.sent ?? 0)
                          const refused = (data.refused as unknown[] | undefined)?.length ?? 0
                          return `נכנסו לתור ${queued}, ${done} כבר נשלחו.${queued > done ? ' השאר יישלחו בדקות הקרובות.' : ''}${refused ? ` ${refused} לא נשלחו.` : ''}`
                        })
                      }
                      className="h-9 rounded-lg bg-emerald-700 px-3 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {busy ? 'שולח… (זה יכול לקחת כמה דקות)' : 'כן, שלח'}
                    </button>
                    <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="h-9 rounded-lg border border-stone-300 px-3 text-sm font-semibold text-stone-700">
                      ביטול
                    </button>
                  </div>
                )}
              </div>
              <ul className="space-y-2">
                {waiting.map((recipient) => (
                  <WaitingRow
                    key={keyOf(recipient)}
                    recipient={recipient}
                    template={board.templates[recipient.side]}
                    checked={selected.has(keyOf(recipient))}
                    onCheck={(checked) => {
                      setConfirming(false)
                      setSelected((current) => {
                        const next = new Set(current)
                        if (checked) next.add(keyOf(recipient))
                        else next.delete(keyOf(recipient))
                        return next
                      })
                    }}
                    busy={busy}
                    sendLocked={sendLocked}
                    run={run}
                  />
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {tab === 'sent' && (
        <section className="space-y-3">
          <div className="flex flex-wrap gap-2 text-sm">
            {(['opened', 'delivered', 'sent', 'queued', 'bounced', 'failed'] as WelcomeStatus[]).map((status) =>
              counts[status] ? (
                <span key={status} className={`rounded-full px-2.5 py-0.5 font-semibold ${STATUS_TONE[status]}`}>
                  {WELCOME_STATUS_LABEL[status]}: <span className="tnum">{counts[status]}</span>
                </span>
              ) : null
            )}
          </div>
          <p className="text-sm text-stone-500">
            &quot;נמסר&quot; הוא המדד האמין. &quot;נפתח&quot; מופיע רק כשמעקב הפתיחה פעיל ב-Resend, והוא בערך: יש תוכנות מייל שפותחות הכול ויש שחוסמות.
          </p>
          {sent.length === 0 ? (
            <p className="rounded-xl bg-white p-4 text-stone-600">עוד לא נשלח אף מייל ברוכים הבאים.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
              <table className="w-full text-sm">
                <thead className="bg-stone-50 text-stone-600">
                  <tr>
                    <th className="px-3 py-2 text-start font-semibold">מי</th>
                    <th className="px-3 py-2 text-start font-semibold">מייל</th>
                    <th className="px-3 py-2 text-start font-semibold">אושר</th>
                    <th className="px-3 py-2 text-start font-semibold">מצב</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {sent.map((recipient) => (
                    <tr key={keyOf(recipient)} className="border-t border-stone-100 align-top">
                      <td className="px-3 py-2">
                        <span className="font-semibold text-stone-900">{recipient.name}</span>
                        <span className="ms-1 text-stone-500">· {SIDE_LABEL[recipient.side]}</span>
                      </td>
                      <td className="px-3 py-2 text-stone-600" dir="ltr">{recipient.email}</td>
                      <td className="tnum whitespace-nowrap px-3 py-2 text-stone-600">{day(recipient.decidedAt)}</td>
                      <td className="px-3 py-2">
                        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 font-semibold ${STATUS_TONE[recipient.status]}`}>
                          {WELCOME_STATUS_LABEL[recipient.status]}
                        </span>
                        {recipient.error && <div className="mt-1 text-red-700">{recipient.error}</div>}
                      </td>
                      <td className="px-3 py-2">
                        {recipient.mayResend && (
                          <button
                            type="button"
                            disabled={busy || sendLocked}
                            onClick={() =>
                              run(async () => {
                                const data = await post({ action: 'send', again: true, targets: [{ side: recipient.side, id: recipient.id }] })
                                const refused = (data.refused as { reason: string }[] | undefined) ?? []
                                return refused.length ? `לא נשלח: ${refused[0].reason}` : `נשלח שוב ל${recipient.name}`
                              })
                            }
                            className="whitespace-nowrap rounded-lg border border-stone-300 px-2 py-1 text-sm font-semibold text-stone-700 disabled:opacity-50"
                          >
                            שלח שוב
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'skipped' && (
        <section className="space-y-2">
          {skipped.length === 0 ? (
            <p className="rounded-xl bg-white p-4 text-stone-600">לא דילגת על אף אחד.</p>
          ) : (
            <ul className="space-y-2">
              {skipped.map((recipient) => (
                <li key={keyOf(recipient)} className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 bg-white p-3">
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-stone-900">{recipient.name}</span>
                    <span className="ms-1 text-sm text-stone-500">· {SIDE_LABEL[recipient.side]} · <span dir="ltr">{recipient.email}</span></span>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      run(async () => (await post({ action: 'unskip', target: { side: recipient.side, id: recipient.id } }), `${recipient.name} חזר לממתינים`))
                    }
                    className="flex h-9 items-center gap-1 rounded-lg border border-stone-300 px-3 text-sm font-semibold text-stone-700 disabled:opacity-50"
                  >
                    <RotateCcw size={14} /> החזר לממתינים
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === 'templates' && (
        <div className="space-y-4">
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            זו הודעת שירות, ולכן נשלחת גם למי שלא הסכים לדיוור. אל תכניס כאן מבצע, הנחה או הצעה: אז היא נחשבת פרסומת לפי החוק (סעיף 30א), וצריך הסכמה מראש.
          </p>
          {SIDES.map((side) => (
            <TemplateEditor
              key={side}
              side={side}
              draft={templateDrafts[side]}
              setDraft={(draft) => setTemplateDrafts((current) => ({ ...current, [side]: draft }))}
              dirty={unsaved.includes(side)}
              customised={board.customised[side]}
              busy={busy}
              run={run}
            />
          ))}
        </div>
      )}
    </div>
  )
}
