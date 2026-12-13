'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Loader2 } from 'lucide-react'
import {
  ANSWER_LABELS,
  ANSWERS,
  CONSENT_TEXT,
  INTERESTS,
  REASONS,
  SUPPLIER_FIELDS,
  type Answer,
  type Audience,
  type SurveyPage,
  type Utm,
} from '@/lib/expo-survey'
import { rememberUtm, storeAnswer, storedAnswer, track, visitorId } from './expo-client'

type Stage = 'ask' | 'details' | 'thanks'

/** Milliseconds since the box was shown; a vote faster than a person can read is a script. */
function elapsedSince(start: number): number {
  return Date.now() - start
}

const THANKS: Record<Audience, [string, string]> = {
  supplier: ['תודה על המשוב!', 'אנחנו בונים את הקונספט יחד עם אנשי ענף הנגרות בישראל. התשובה שלכם תעזור לנו להחליט כיצד להתקדם.'],
  carpenter: ['תודה על העזרה!', 'אנחנו רוצים לבנות תערוכה שבאמת תתאים לנגרים בישראל, והמשוב שלכם חשוב לנו.'],
}

const NO_TITLE: Record<Audience, string> = {
  supplier: 'מה הסיבה שלא הייתם משתתפים?',
  carpenter: 'מה פחות מתאים לכם ברעיון?',
}

const input =
  'h-13 w-full rounded-xl border-[1.5px] border-hair bg-white px-3.5 text-base text-ink placeholder:text-faint focus:border-brand focus:outline-none'

function Field({ label, optional, children }: { label: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[15px] font-bold text-navy">
        {label}
        {optional && <span className="font-semibold text-faint"> (לא חובה)</span>}
      </span>
      {children}
    </label>
  )
}

function Chip({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex min-h-11.5 items-center gap-2 rounded-full border-[1.5px] px-4 py-2 text-base font-bold ${
        on ? 'border-brand bg-brand-soft text-brand-ink' : 'border-hair bg-white text-ink'
      }`}
    >
      <span className={`grid size-5 place-items-center rounded-md border-2 ${on ? 'border-brand bg-brand text-white' : 'border-stone-300'}`}>
        {on && <Check size={13} strokeWidth={3} />}
      </span>
      {label}
    </button>
  )
}

/**
 * The question, its three answers, and what follows each. The vote is saved
 * on the first tap, before anything else is asked: a visitor who leaves right
 * after still counts. Details are optional and fill in the same row.
 */
export default function VoteBox({
  audience,
  page,
  question,
  utm: urlUtm,
  more,
}: {
  audience: Audience
  page: SurveyPage
  question: string
  utm: Utm
  more?: { href: string; label: string }
}) {
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [stage, setStage] = useState<Stage>('ask')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [interests, setInterests] = useState<string[]>([])
  const [reasons, setReasons] = useState<string[]>([])
  const [reasonOther, setReasonOther] = useState('')
  const [form, setForm] = useState({ contactName: '', businessName: '', field: '', phone: '', email: '', contact: '', wantsToShow: '' })
  const [consent, setConsent] = useState(false)
  const [website, setWebsite] = useState('')
  const shownAt = useRef(0)
  const formTracked = useRef(false)

  useEffect(() => {
    shownAt.current = elapsedSince(0)
    // A visitor who already answered (on the other page) sees their answer.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this browser's storage after hydration
    setAnswer(storedAnswer(audience))
  }, [audience])

  const utm = () => rememberUtm(urlUtm)

  async function send(body: Record<string, unknown>): Promise<boolean> {
    setSaving(true)
    setError(null)
    try {
      const response = await fetch('/api/expo/vote', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ visitorId: visitorId(), audience, page, utm: utm(), website, elapsed: elapsedSince(shownAt.current), ...body }),
      })
      const result = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        setError(result.error ?? 'לא הצלחנו לשמור כרגע. נסו שוב בעוד רגע.')
        return false
      }
      return true
    } catch {
      setError('אין חיבור כרגע. נסו שוב בעוד רגע.')
      return false
    } finally {
      setSaving(false)
    }
  }

  async function vote(next: Answer) {
    const previous = answer
    setAnswer(next)
    const ok = await send({ answer: next })
    if (!ok) {
      setAnswer(previous)
      return
    }
    storeAnswer(audience, next)
    setStage('details')
    if (next !== 'no' && !formTracked.current) {
      formTracked.current = true
      track('expo_contact_form_opened', { audience, page, answer: next, utm: utm() })
    }
  }

  function toggle(list: string[], set: (value: string[]) => void, key: string, event?: boolean) {
    const on = list.includes(key)
    set(on ? list.filter((item) => item !== key) : [...list, key])
    if (event && !on) track('expo_interest_selected', { audience, page, answer, detail: key, utm: utm() })
  }

  async function sendDetails(event: React.FormEvent) {
    event.preventDefault()
    if (!answer) return
    const body: Record<string, unknown> = { answer }
    if (answer === 'no') {
      body.reasons = reasons
      body.reasonOther = reasons.includes('other') ? reasonOther : null
    } else {
      if (audience === 'carpenter') body.interests = interests
      const anyContact = audience === 'carpenter' ? form.contact.trim() : form.phone.trim() || form.email.trim()
      if (audience === 'supplier') {
        body.field = form.field || null
        body.wantsToShow = form.wantsToShow
      }
      if (anyContact) {
        body.contactName = form.contactName
        body.businessName = form.businessName
        if (audience === 'carpenter') body.contact = form.contact
        else {
          body.phone = form.phone
          body.email = form.email
        }
        body.consent = consent
      } else if (form.contactName.trim() || form.businessName.trim()) {
        setError('כדי שנוכל לחזור אליכם צריך טלפון או מייל. אפשר גם לדלג.')
        return
      }
    }
    if (await send(body)) setStage('thanks')
  }

  const labels = ANSWER_LABELS[audience]

  if (stage === 'thanks') {
    const [title, text] = THANKS[audience]
    return (
      <div className="rounded-3xl border-2 border-brand-line bg-white p-6 text-center shadow-[0_24px_50px_-30px_rgba(30,42,59,.35)] sm:p-8" aria-live="polite">
        <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-ok-soft text-ok">
          <Check size={32} />
        </div>
        <h2 className="text-2xl font-extrabold text-navy sm:text-3xl">{title}</h2>
        <p className="mx-auto mt-2 max-w-lg text-[17px] text-muted">{text}</p>
        <button type="button" onClick={() => setStage('ask')} className="mt-4 text-[15px] font-semibold text-faint underline">
          שיניתם את דעתכם? לשינוי התשובה
        </button>
      </div>
    )
  }

  return (
    <div className="rounded-3xl border-2 border-brand-line bg-white p-5 shadow-[0_24px_50px_-30px_rgba(30,42,59,.35)] sm:p-8">
      <h2 className="text-[23px] leading-tight font-extrabold text-navy sm:text-[28px]">{question}</h2>
      <p className="mt-1.5 text-[14.5px] font-semibold text-faint">בלי הרשמה ובלי התחייבות. לוקח 5 שניות.</p>

      <div role="radiogroup" aria-label={question} className="mt-5 grid gap-2.5 sm:grid-cols-3 sm:gap-3">
        {ANSWERS.map((key) => {
          const on = answer === key
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={saving}
              onClick={() => vote(key)}
              className={`flex min-h-16.5 items-center gap-3 rounded-2xl border-2 px-4.5 py-3 text-start text-lg leading-snug font-extrabold text-navy transition-colors ${
                on ? 'border-brand bg-brand-soft' : 'border-hair bg-white hover:border-brand-line'
              }`}
            >
              <span className={`grid size-6.5 flex-none place-items-center rounded-full border-2 ${on ? 'border-brand bg-brand' : 'border-stone-300'}`}>
                {on && <span className="size-2.5 rounded-full bg-white" />}
              </span>
              {labels[key]}
            </button>
          )
        })}
      </div>

      {/* Never shown to people; a script that fills every field fills this one too. */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden
        value={website}
        onChange={(event) => setWebsite(event.target.value)}
        className="absolute -left-[9999px] h-0 w-0 opacity-0"
      />

      {error && (
        <p role="alert" className="mt-3 text-[15px] font-bold text-red-700">
          {error}
        </p>
      )}

      {stage === 'ask' && answer && !saving && (
        <p className="mt-3.5 text-[15px] font-bold text-ok">התשובה שלכם שמורה ({labels[answer]}). אפשר לשנות אותה בכל רגע.</p>
      )}

      {stage === 'ask' && more && (
        <Link
          href={more.href}
          className="mt-4.5 flex items-center justify-between gap-3 rounded-2xl bg-navy-soft px-4.5 py-4 text-base font-extrabold text-navy sm:text-[17px]"
        >
          <span>{more.label}</span>
          <ArrowLeft size={22} />
        </Link>
      )}

      {stage === 'details' && answer && (
        <form onSubmit={sendDetails} className="mt-1">
          <p className="mt-3.5 flex items-center gap-2 text-[15px] font-bold text-ok" aria-live="polite">
            <Check size={18} />
            התשובה נשמרה. אפשר לשנות אותה בכל רגע.
          </p>

          {answer === 'no' ? (
            <div className="mt-5 border-t border-dashed border-hair pt-5">
              <h3 className="text-xl font-extrabold text-navy">{NO_TITLE[audience]}</h3>
              <p className="mt-0.5 text-[15px] text-muted">לא חובה, אבל זה עוזר לנו מאוד.</p>
              <div className="mt-3.5 flex flex-wrap gap-2.5">
                {REASONS[audience].map(([key, label]) => (
                  <Chip key={key} on={reasons.includes(key)} label={label} onClick={() => toggle(reasons, setReasons, key)} />
                ))}
              </div>
              {reasons.includes('other') && (
                <div className="mt-3.5">
                  <Field label="ספרו לנו במילים שלכם" optional>
                    <input className={input} maxLength={300} value={reasonOther} onChange={(event) => setReasonOther(event.target.value)} />
                  </Field>
                </div>
              )}
            </div>
          ) : (
            <>
              {audience === 'carpenter' && (
                <div className="mt-5 border-t border-dashed border-hair pt-5">
                  <h3 className="text-xl font-extrabold text-navy">מה הכי הייתם רוצים לראות בתערוכה?</h3>
                  <p className="mt-0.5 text-[15px] text-muted">אפשר לסמן כמה.</p>
                  <div className="mt-3.5 flex flex-wrap gap-2.5">
                    {INTERESTS.map(([key, label]) => (
                      <Chip key={key} on={interests.includes(key)} label={label} onClick={() => toggle(interests, setInterests, key, true)} />
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-5 border-t border-dashed border-hair pt-5">
                <h3 className="text-xl font-extrabold text-navy">
                  {audience === 'supplier' ? 'נשאיר פרטים כדי שנחזור אליכם?' : 'רוצים שנעדכן אתכם כשהתערוכה תיפתח?'}
                </h3>
                <p className="mt-0.5 text-[15px] text-muted">לא חובה. טלפון או מייל, אחד מהם מספיק.</p>
                <div className="mt-3.5 grid gap-3.5 sm:grid-cols-2">
                  <Field label={audience === 'supplier' ? 'שם איש הקשר' : 'שם'}>
                    <input className={input} maxLength={80} autoComplete="name" value={form.contactName} onChange={(event) => setForm({ ...form, contactName: event.target.value })} />
                  </Field>
                  <Field label={audience === 'supplier' ? 'שם החברה' : 'שם העסק'}>
                    <input className={input} maxLength={120} autoComplete="organization" value={form.businessName} onChange={(event) => setForm({ ...form, businessName: event.target.value })} />
                  </Field>
                  {audience === 'supplier' ? (
                    <>
                      <Field label="תחום פעילות">
                        <select className={input} value={form.field} onChange={(event) => setForm({ ...form, field: event.target.value })}>
                          <option value="">בחרו תחום</option>
                          {SUPPLIER_FIELDS.map(([key, label]) => (
                            <option key={key} value={key}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="טלפון">
                        <input className={input} type="tel" inputMode="tel" dir="ltr" autoComplete="tel" maxLength={20} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
                      </Field>
                      <div className="sm:col-span-2">
                        <Field label="מייל">
                          <input className={input} type="email" dir="ltr" autoComplete="email" maxLength={160} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
                        </Field>
                      </div>
                      <div className="sm:col-span-2">
                        <Field label="מה הייתם רוצים להציג בתערוכה?" optional>
                          <textarea
                            className={`${input} h-24 py-3`}
                            maxLength={600}
                            placeholder="מוצרים חדשים, הדגמות, קטלוג…"
                            value={form.wantsToShow}
                            onChange={(event) => setForm({ ...form, wantsToShow: event.target.value })}
                          />
                        </Field>
                      </div>
                    </>
                  ) : (
                    <div className="sm:col-span-2">
                      <Field label="טלפון או מייל">
                        <input className={input} dir="ltr" autoComplete="email" maxLength={160} value={form.contact} onChange={(event) => setForm({ ...form, contact: event.target.value })} />
                      </Field>
                    </div>
                  )}
                </div>
                <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-hair bg-warm px-4 py-3.5 text-[15.5px] text-ink">
                  <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-0.5 size-6 flex-none accent-[#F29A12]" />
                  <span>
                    {CONSENT_TEXT}{' '}
                    <Link href="/terms#privacy" target="_blank" className="font-bold text-brand-ink underline">
                      מדיניות הפרטיות
                    </Link>
                  </span>
                </label>
              </div>
            </>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-13.5 w-full items-center justify-center gap-2 rounded-2xl bg-brand px-6 text-[17.5px] font-extrabold text-[#1A1205] shadow-[0_8px_22px_-10px_rgba(242,154,18,.9)] disabled:opacity-60 sm:w-auto"
            >
              {saving && <Loader2 size={18} className="animate-spin" />}
              שליחה
            </button>
            <button type="button" onClick={() => setStage('thanks')} className="text-[15.5px] font-bold text-muted underline">
              {answer === 'no' ? 'דלג' : 'רק ההצבעה, בלי פרטים'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
