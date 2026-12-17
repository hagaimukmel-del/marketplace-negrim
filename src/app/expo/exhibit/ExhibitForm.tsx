'use client'

import { useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, FileText, Image as ImageIcon, Phone, Store, Video } from 'lucide-react'
import Logo from '@/components/brand/Logo'
import { PILOT_FREE_LABEL } from '@/lib/supplier-plans'
import { EXPO_LIMITS, EXPO_MEDIA_RETENTION_MONTHS } from '@/lib/expo'

const EMPTY = {
  company_name: '',
  business_id: '',
  contact_name: '',
  phone: '',
  email: '',
  city: '',
  sells_note: '',
}

const MB = 1024 * 1024
const INPUT = 'mt-1 h-12 w-full rounded-lg border border-stone-300 px-3'

/** What the stand holds, so a company knows what to prepare before it is approved. */
const PREPARE = [
  { Icon: Store, text: 'לוגו וכמה מילים על העסק' },
  { Icon: ImageIcon, text: `עד ${EXPO_LIMITS.imagesPerStand} תמונות, עד ${EXPO_LIMITS.imageMaxBytes / MB}MB כל אחת` },
  { Icon: Video, text: `סרטון לכל מוצר, עד ${EXPO_LIMITS.videoMaxSeconds} שניות ועד ${EXPO_LIMITS.largeFileMaxBytes / MB}MB` },
  { Icon: FileText, text: `עד ${EXPO_LIMITS.catalogsPerStand} קטלוגים ב-PDF, עד ${EXPO_LIMITS.largeFileMaxBytes / MB}MB כל אחד` },
  { Icon: Phone, text: 'טלפון, וואטסאפ וקישור לאתר שלכם' },
]

/**
 * A company signs up to exhibit only. Like the supplier sign-up, submitting
 * grants nothing: the operator approves by hand, and the approval email
 * carries the link into the stand editor, where the files are uploaded.
 */
export default function ExhibitForm({ source = null, preview = false }: { source?: string | null; preview?: boolean }) {
  const [form, setForm] = useState(EMPTY)
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<{ existing: boolean; message?: string } | null>(null)

  const set = (key: keyof typeof EMPTY, value: string) => setForm((prev) => ({ ...prev, [key]: value }))

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/expo/exhibit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, accept_terms: acceptTerms, ref: source }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'ההרשמה נכשלה')
      setDone({ existing: Boolean(data.existing), message: data.message })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ההרשמה נכשלה')
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <main dir="rtl" className="min-h-screen bg-stone-50 px-4 py-10">
        <div className="mx-auto max-w-md rounded-xl border border-stone-200 bg-white p-6 text-center">
          <CheckCircle2 size={40} className="mx-auto text-emerald-700" />
          <h1 className="mt-3 text-xl font-bold text-stone-900">{done.existing ? 'ההרשמה כבר אצלנו' : 'ההרשמה נשלחה'}</h1>
          <p className="mt-2 text-stone-600">
            {done.message ??
              'נעבור על הפרטים ונחזור אליכם. אחרי האישור יגיע אליכם במייל קישור לביתן, ושם מעלים את הלוגו, התמונות, הסרטונים והקטלוגים.'}
          </p>
        </div>
      </main>
    )
  }

  return (
    <>
      {preview && (
        <div className="bg-stone-900 px-4 py-1.5 text-center text-sm font-bold text-white">
          תצוגה מקדימה למנהל. העמוד סגור לציבור עד שמפעילים את EXPO_EXHIBITORS_OPEN. הרשמה מכאן נשמרת כספק אמיתי.
        </div>
      )}
      <main dir="rtl" className="min-h-screen bg-stone-50 px-4 py-10">
        <div className="mx-auto max-w-md">
          <div className="mb-6 flex justify-center">
            <Logo size="md" tagline="always" />
          </div>

          <h1 className="text-2xl font-bold text-stone-900">הרשמה כמציגים בתערוכת הנגרות</h1>
          <p className="mt-2 text-stone-600">
            לספקים שרוצים להציג בתערוכה בלבד. העסק מקבל ביתן משלו, והנגריות פונות אליכם ישירות. ההרשמה לא
            מכניסה אתכם לקטלוג של האתר.
          </p>

          <div className="mt-5 rounded-xl border border-stone-200 bg-white p-4">
            <h2 className="font-bold text-stone-900">מה תעלו לביתן אחרי האישור</h2>
            <ul className="mt-2 space-y-1.5">
              {PREPARE.map(({ Icon, text }) => (
                <li key={text} className="flex items-start gap-2 text-base text-stone-700">
                  <Icon size={18} className="mt-0.5 shrink-0 text-stone-500" />
                  {text}
                </li>
              ))}
            </ul>
          </div>

          <form onSubmit={submit} className="mt-5 space-y-4 rounded-xl border border-stone-200 bg-white p-5">
            <label className="block">
              <span className="text-base font-medium text-stone-700">
                שם החברה <span className="text-red-600">*</span>
              </span>
              <input value={form.company_name} onChange={(e) => set('company_name', e.target.value)} required placeholder="שם החברה בע״מ" className={INPUT} />
            </label>

            <label className="block">
              <span className="text-base font-medium text-stone-700">
                ח.פ / ע.מ <span className="text-red-600">*</span>
              </span>
              <input
                value={form.business_id}
                onChange={(e) => set('business_id', e.target.value)}
                required
                inputMode="numeric"
                placeholder="512345678"
                className={`tnum ${INPUT}`}
              />
            </label>

            <label className="block">
              <span className="text-base font-medium text-stone-700">
                טלפון <span className="text-red-600">*</span>
              </span>
              <input value={form.phone} onChange={(e) => set('phone', e.target.value)} required type="tel" inputMode="tel" placeholder="050-1234567" className={INPUT} />
            </label>

            <label className="block">
              <span className="text-base font-medium text-stone-700">איש קשר</span>
              <input value={form.contact_name} onChange={(e) => set('contact_name', e.target.value)} placeholder="שם מלא" className={INPUT} />
            </label>

            <label className="block">
              <span className="text-base font-medium text-stone-700">
                מייל (אליו יגיע קישור הכניסה לביתן) <span className="text-red-600">*</span>
              </span>
              <input value={form.email} onChange={(e) => set('email', e.target.value)} type="email" required dir="ltr" placeholder="info@example.co.il" className={INPUT} />
            </label>

            <label className="block">
              <span className="text-base font-medium text-stone-700">עיר</span>
              <input value={form.city} onChange={(e) => set('city', e.target.value)} placeholder="תל אביב" className={INPUT} />
            </label>

            <label className="block">
              <span className="text-base font-medium text-stone-700">מה תציגו בתערוכה?</span>
              <textarea
                value={form.sells_note}
                onChange={(e) => set('sells_note', e.target.value)}
                rows={3}
                maxLength={600}
                placeholder="מכונות, פרזול, תוכנות תכנון…"
                className="mt-1 w-full rounded-lg border border-stone-300 p-3"
              />
            </label>

            <div className="rounded-lg bg-stone-100 p-3 text-base text-stone-700">
              <b className="block text-stone-900">{PILOT_FREE_LABEL}</b>
              <span className="mt-1 block text-sm text-stone-500">
                הקבצים בביתן נשמרים {EXPO_MEDIA_RETENTION_MONTHS} חודשים מסוף התערוכה ואז נמחקים. נשלח תזכורת שבוע לפני.
              </span>
            </div>

            <label className="flex items-start gap-3 rounded-lg border border-stone-200 p-3">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                required
                className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700"
              />
              <span className="text-base text-stone-800">
                קראתי ואני מסכים/ה ל
                <a href="/terms" target="_blank" rel="noreferrer" className="font-semibold text-emerald-800 underline">
                  תקנון
                </a>{' '}
                ול
                <a href="/terms/suppliers#expo" target="_blank" rel="noreferrer" className="font-semibold text-emerald-800 underline">
                  נספח הספקים והמציגים
                </a>
                . יש לנו זכות להשתמש בלוגו, בתמונות, בסרטונים ובקטלוגים שנעלה. <span className="text-red-600">*</span>
              </span>
            </label>

            {error && <p className="rounded-lg bg-red-50 p-3 text-base text-red-700">{error}</p>}

            <button
              type="submit"
              disabled={busy || !form.company_name || !form.business_id || !form.phone || !form.email || !acceptTerms}
              className="h-12 w-full rounded-lg bg-emerald-700 font-bold text-white disabled:opacity-50"
            >
              {busy ? 'שולח…' : 'שלח הרשמה'}
            </button>

            <p className="text-center text-sm text-stone-500">כל מציג מאושר ידנית. אחרי האישור נשלח לכם קישור לביתן.</p>
          </form>

          <p className="mt-4 text-center text-base text-stone-600">
            רוצים גם לקבל הזמנות דרך האתר?{' '}
            <Link href="/supplier/join" className="font-semibold text-emerald-700 underline">
              להצטרפות כספק
            </Link>
          </p>
        </div>
      </main>
    </>
  )
}
