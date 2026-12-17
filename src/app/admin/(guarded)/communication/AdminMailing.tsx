'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { FlaskConical, Megaphone, Send } from 'lucide-react'
import {
  BODY_MAX,
  MAIL_AUDIENCES,
  SUBJECT_MAX,
  isMarketingMailing,
  isSurveyMailAudience,
  mayMail,
  offerWordsIn,
  type MailAudience,
} from '@/lib/admin-mail-rules'

export const AUDIENCE_LABEL: Record<MailAudience, string> = {
  suppliers: 'כל הספקים המאושרים',
  carpenters: 'נגריות שהסכימו לדיוור',
  carpenters_all: 'הודעת שירות לכל הנגריות',
  expo_survey_yes: 'ספקים שענו "כן" בסקר התערוכה',
  expo_survey_maybe: 'ספקים שענו "אולי" בסקר התערוכה',
  expo_survey_no: 'ספקים שענו "לא" בסקר התערוכה',
}

export type MailTemplates = Partial<Record<MailAudience, { subject: string; body: string }>>

interface Progress {
  mailingId: string | null
  queued: number
  waiting: number
  done: boolean
}

async function call(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const response = await fetch('/api/admin/mail', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'הפעולה נכשלה')
  return data
}

/**
 * One message to a whole list. Three steps: write, then see the count and the
 * mail itself (and optionally get a test copy), then send. A big list is sent
 * in stretches while the page is open, with progress.
 */
export default function AdminMailing({
  audiences = MAIL_AUDIENCES,
  templates = {},
  title = 'שליחת מייל לכולם',
  intro = 'מייל לספק או לנגר אחד שולחים מהשורה שלו ברשימת הספקים או הנגרים. כאן שולחים הודעה אחת לרשימה שלמה. תשובות מגיעות ל-nagarim.b2b@gmail.com.',
  counts,
}: {
  /** The lists to choose from; /admin/communication has the general three. */
  audiences?: MailAudience[]
  /** A ready text per list, editable; switching lists loads that list's text. */
  templates?: MailTemplates
  title?: string
  intro?: string
  /** How many each list holds, shown on its button. */
  counts?: Partial<Record<MailAudience, number>>
} = {}) {
  const router = useRouter()
  const [audience, setAudience] = useState<MailAudience>(audiences[0])
  const [subject, setSubject] = useState(templates[audiences[0]]?.subject ?? '')
  const [body, setBody] = useState(templates[audiences[0]]?.body ?? '')
  const [marked, setMarked] = useState(false)
  const [serviceConfirmed, setServiceConfirmed] = useState(false)
  const [count, setCount] = useState<number | null>(null)
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const marketing = isMarketingMailing(audience, marked)
  const ready = subject.trim() && body.trim() && mayMail(audience, serviceConfirmed)
  const offerWords = audience === 'carpenters_all' ? offerWordsIn(`${subject}\n${body}`) : []
  const draft = { audience, subject, body, marketing: marked }

  const reset = () => {
    setCount(null)
    setPreview(null)
    setMessage(null)
  }

  const check = async () => {
    setBusy(true)
    setMessage(null)
    try {
      const response = await fetch(`/api/admin/mail?audience=${audience}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'לא הצלחתי לספור נמענים')
      const shown = await call({ action: 'preview', ...draft })
      setPreview({ subject: String(shown.subject), html: String(shown.html) })
      setCount(data.count)
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'לא הצלחתי לספור נמענים' })
    } finally {
      setBusy(false)
    }
  }

  const test = async () => {
    setBusy(true)
    setMessage(null)
    try {
      await call({ action: 'test', ...draft })
      setMessage({ ok: true, text: 'מייל בדיקה נשלח ל-nagarim.b2b@gmail.com. הנושא מתחיל ב-"[בדיקה]".' })
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'מייל הבדיקה נכשל' })
    } finally {
      setBusy(false)
    }
  }

  const send = async () => {
    setBusy(true)
    setMessage(null)
    try {
      const data = await call({ ...draft, serviceConfirmed })
      let state: Progress = {
        mailingId: typeof data.mailingId === 'string' ? data.mailingId : null,
        queued: Number(data.queued ?? 0),
        waiting: Number(data.waiting ?? 0),
        done: false,
      }
      setProgress(state)
      setSubject('')
      setBody('')
      setServiceConfirmed(false)
      reset()
      // Keep sending while the page is open; a closed page leaves the rest to the outbox's own runs.
      while (state.mailingId && state.waiting > 0) {
        const more = await call({ action: 'continue', mailing: state.mailingId })
        const waiting = Number(more.waiting ?? 0)
        if (waiting >= state.waiting && Number(more.sent ?? 0) === 0) break // nothing moved: retries wait for later
        state = { ...state, waiting }
        setProgress(state)
      }
      setProgress({ ...state, done: true })
      router.refresh()
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'השליחה נכשלה' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
      <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
        <Megaphone size={16} className="text-emerald-700" />
        {title}
      </h2>
      <p className="text-sm text-stone-600">{intro}</p>

      <div className="flex flex-wrap gap-2">
        {audiences.map((key) => (
          <button
            key={key}
            type="button"
            disabled={busy}
            onClick={() => {
              setAudience(key)
              setServiceConfirmed(false)
              const template = templates[key]
              if (template) {
                setSubject(template.subject)
                setBody(template.body)
              }
              reset()
            }}
            className={`h-9 rounded-lg border px-3 text-sm font-semibold ${audience === key ? 'border-emerald-700 bg-emerald-50 text-emerald-800' : 'border-stone-300 text-stone-700'}`}
          >
            {AUDIENCE_LABEL[key]}
            {counts?.[key] !== undefined && <span className="tnum"> ({counts[key]})</span>}
          </button>
        ))}
      </div>

      {audience === 'carpenters' && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          לפי החוק (סעיף 30א) נשלח רק לנגריות שהסכימו לקבל דיוור ואימתו את המייל. הנושא יתחיל ב&quot;פרסומת:&quot; ובתחתית יופיע קישור הסרה.
        </p>
      )}
      {audience === 'carpenters_all' && (
        <div className="space-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          <p>
            נשלח לכל נגרייה פעילה עם מייל, גם למי שלא הסכים לדיוור. לכן מותר רק הודעת שירות: שינוי בתקנון, תקלה, עדכון שכל משתמש חייב לדעת. בלי מבצע, הנחה או הצעה, אחרת זו פרסומת אסורה.
          </p>
          <label className="flex items-start gap-2 font-semibold">
            <input
              type="checkbox"
              checked={serviceConfirmed}
              onChange={(event) => {
                setServiceConfirmed(event.target.checked)
                reset()
              }}
              className="mt-1"
            />
            <span>אני מאשר שזו הודעת שירות ואין בה שום פרסומת.</span>
          </label>
          {offerWords.length > 0 && (
            <p className="font-semibold text-red-700">שים לב: בהודעה מופיע &quot;{offerWords.join('", "')}&quot;. זה נשמע כמו הצעה. אם זו פרסומת, שלח ל&quot;נגריות שהסכימו לדיוור&quot;.</p>
          )}
        </div>
      )}
      {isSurveyMailAudience(audience) && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          נשלח רק למי שסימן בסקר את תיבת ההסכמה והשאיר מייל. ההסכמה הייתה ליצירת קשר בנושא התערוכה בלבד, לכן בלי מבצעים או הצעות על מוצרים.
        </p>
      )}
      {audience === 'suppliers' && (
        <label className="flex items-start gap-2 text-sm text-stone-700">
          <input
            type="checkbox"
            checked={marked}
            onChange={(event) => {
              setMarked(event.target.checked)
              reset()
            }}
            className="mt-1"
          />
          <span>זו הודעה פרסומית (מבצע, הצעה). הנושא יתחיל ב&quot;פרסומת:&quot; ותתווסף אפשרות הסרה. השאר ריק להודעה תפעולית.</span>
        </label>
      )}

      <input
        value={subject}
        onChange={(event) => {
          setSubject(event.target.value)
          reset()
        }}
        maxLength={SUBJECT_MAX}
        placeholder="נושא"
        className="h-10 w-full rounded-lg border border-stone-300 px-3 text-base"
      />
      <textarea
        value={body}
        onChange={(event) => {
          setBody(event.target.value)
          reset()
        }}
        maxLength={BODY_MAX}
        rows={7}
        placeholder="תוכן ההודעה. שורה ריקה מתחילה פסקה חדשה. &quot;שלום <שם>,&quot; נוסף לבד."
        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base"
      />

      {count === null ? (
        <button
          type="button"
          disabled={busy || !ready}
          onClick={check}
          className="flex h-10 items-center gap-1.5 rounded-lg border border-stone-300 px-4 text-sm font-semibold text-stone-700 disabled:opacity-50"
        >
          המשך לתצוגה מקדימה
        </button>
      ) : (
        <div className="space-y-3 rounded-lg bg-stone-50 p-3">
          <p className="text-sm text-stone-700">
            יישלח אל <span className="tnum font-bold">{count}</span> נמענים ({AUDIENCE_LABEL[audience]}). כך זה ייראה{marketing ? ', עם "פרסומת:" וקישור הסרה' : ''}:
          </p>
          {preview && (
            <div className="space-y-1">
              <p className="text-sm text-stone-600">
                נושא: <span className="font-semibold text-stone-900">{preview.subject}</span>
              </p>
              <iframe title="תצוגה מקדימה" srcDoc={preview.html} sandbox="" className="h-[26rem] w-full rounded-lg border border-stone-200 bg-white" />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || count === 0}
              onClick={send}
              className="flex h-10 items-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Send size={14} />
              {busy ? 'עובד…' : `שלח ל-${count}`}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={test}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-stone-300 px-4 text-sm font-semibold text-stone-700 disabled:opacity-50"
            >
              <FlaskConical size={14} />
              שלח לי בדיקה
            </button>
            <button type="button" disabled={busy} onClick={reset} className="h-10 rounded-lg border border-stone-300 px-4 text-sm font-semibold text-stone-700">
              חזרה לעריכה
            </button>
          </div>
        </div>
      )}

      {progress && (
        <div role="status" className="space-y-1 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          <p>
            {progress.done
              ? progress.waiting > 0
                ? `נכנסו לתור ${progress.queued}. נשארו ${progress.waiting} שיישלחו בהמשך, גם אם תסגור את הדף.`
                : `נשלחו כל ${progress.queued} המיילים. המצב של כל נמען מופיע בהיסטוריה למטה.`
              : `שולח… ${progress.queued - progress.waiting} מתוך ${progress.queued}. אפשר להשאיר את הדף פתוח כדי שזה ילך מהר יותר.`}
          </p>
          {progress.queued > 0 && (
            <div className="h-2 overflow-hidden rounded-full bg-emerald-100">
              <div className="h-full bg-emerald-700" style={{ width: `${Math.round(((progress.queued - progress.waiting) / progress.queued) * 100)}%` }} />
            </div>
          )}
        </div>
      )}

      {message && (
        <p role="status" className={`rounded-lg p-3 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
          {message.text}
        </p>
      )}
    </section>
  )
}
