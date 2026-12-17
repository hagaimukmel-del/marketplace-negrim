'use client'

import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { ANSWER_SHORT, STATUSES, labelOf, type Answer, type ResponseRow } from '@/lib/expo-survey'
import { SURVEY_MAIL_AUDIENCES, maySurveyRespondentBeMailed, type MailAudience } from '@/lib/admin-mail-rules'
import AdminMailing, { type MailTemplates } from '../communication/AdminMailing'

const ANSWERS: Answer[] = ['yes', 'maybe', 'no']

/**
 * The supplier respondents, one tab per answer, and one general message to a
 * whole group (owner, 2026-12-17). Only those with consent and an email are
 * mailed; the rest stay on the list for a phone call.
 */
export default function SurveyGroups({
  rows,
  templates,
  signupOpen,
}: {
  rows: ResponseRow[]
  templates: MailTemplates
  /** EXPO_EXHIBITORS_OPEN: while off, the sign-up link in the texts answers 404. */
  signupOpen: boolean
}) {
  const suppliers = rows.filter((row) => row.audience === 'supplier')
  const [answer, setAnswer] = useState<Answer>('yes')
  const shown = suppliers.filter((row) => row.answer === answer)
  const mailable = (row: ResponseRow) => maySurveyRespondentBeMailed({ ...row, is_test: false })

  const counts: Partial<Record<MailAudience, number>> = {}
  for (const audience of SURVEY_MAIL_AUDIENCES) {
    const of = audience === 'expo_survey_yes' ? 'yes' : audience === 'expo_survey_maybe' ? 'maybe' : 'no'
    counts[audience] = new Set(suppliers.filter((row) => row.answer === of && mailable(row)).map((row) => row.email!.trim().toLowerCase())).size
  }

  return (
    <section className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
      <h2 className="font-bold text-stone-900">ספקים שענו לסקר, לפי תשובה</h2>
      <div className="flex flex-wrap gap-2" role="tablist">
        {ANSWERS.map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={answer === key}
            onClick={() => setAnswer(key)}
            className={`h-10 rounded-full border px-4 text-base font-semibold ${
              answer === key ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 bg-white text-stone-700'
            }`}
          >
            {ANSWER_SHORT[key]} <span className="tnum">({suppliers.filter((row) => row.answer === key).length})</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-lg bg-stone-50 p-4 text-center text-base text-stone-500">אין ספקים שענו &quot;{ANSWER_SHORT[answer]}&quot;.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-base">
            <thead>
              <tr className="bg-stone-50 text-sm text-stone-500">
                {['עסק', 'איש קשר', 'טלפון', 'מייל', 'יקבל הודעה', 'סטטוס', 'מה רוצה להציג'].map((label) => (
                  <th key={label} className="px-3 py-2 text-start font-semibold">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.id} className="border-t border-stone-100 align-top">
                  <td className="px-3 py-1.5 font-semibold">{row.business_name ?? '-'}</td>
                  <td className="px-3 py-1.5">{row.contact_name ?? '-'}</td>
                  <td className="tnum px-3 py-1.5" dir="ltr">
                    {row.phone ?? '-'}
                  </td>
                  <td className="px-3 py-1.5" dir="ltr">
                    {row.email ?? '-'}
                  </td>
                  <td className="px-3 py-1.5">
                    {mailable(row) ? (
                      <Check size={18} className="text-emerald-700" aria-label="כן" />
                    ) : (
                      <span className="inline-flex items-center gap-1 text-sm text-stone-500">
                        <X size={16} aria-hidden />
                        {row.email ? 'בלי הסכמה' : 'בלי מייל'}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-1.5">{labelOf(STATUSES, row.status)}</td>
                  <td className="px-3 py-1.5 text-sm text-stone-600">{row.wants_to_show ?? row.field ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!signupOpen && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          ההרשמה למציגים (/expo/exhibit) סגורה כרגע לציבור. מי שילחץ על הקישור בתבניות יקבל &quot;לא נמצא&quot; עד שיופעל EXPO_EXHIBITORS_OPEN.
        </p>
      )}

      <AdminMailing
        audiences={SURVEY_MAIL_AUDIENCES}
        templates={templates}
        counts={counts}
        title="שלח הודעה לקבוצה"
        intro="הודעה כללית אחת לכל מי שענה אותה תשובה. התבנית מוכנה, ואפשר לערוך אותה. לפני השליחה רואים תצוגה מקדימה ואפשר לקבל עותק בדיקה. תשובות מגיעות ל-nagarim.b2b@gmail.com."
      />
    </section>
  )
}
