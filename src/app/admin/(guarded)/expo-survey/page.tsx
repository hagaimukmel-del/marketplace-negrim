import {
  AUDIENCE_LABEL,
  TARGET_KEYS,
  TARGET_LABELS,
  percent,
  summarize,
  targetProgress,
  type Audience,
  type AudienceSummary,
  type CountRow,
} from '@/lib/expo-survey'
import { expoSurveyOpen, loadSurveyData } from '@/lib/expo-survey-server'
import TargetsEditor from './TargetsEditor'
import ResponsesTable from './ResponsesTable'
import SurveyGroups from './SurveyGroups'
import { surveyGroupTemplates } from '@/lib/expo-survey-templates'
import { expoExhibitorsOpen } from '@/lib/expo-exhibit-server'
import { siteUrl } from '@/lib/email'

export const dynamic = 'force-dynamic'

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-stone-100 py-1.5 first:border-t-0">
      <span className="text-stone-600">{label}</span>
      <span className="inline-flex items-baseline gap-2">
        {sub && <span className="tnum text-sm font-semibold text-stone-500">{sub}</span>}
        <span className="tnum font-bold text-stone-900">{value}</span>
      </span>
    </div>
  )
}

function AudienceCard({ audience, s }: { audience: Audience; s: AudienceSummary }) {
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4">
      <h2 className="font-bold text-stone-900">{audience === 'supplier' ? 'ספקים' : 'נגרים'}</h2>
      <div className="mt-2 text-base">
        <Stat label="מבקרים ייחודיים (משוער)" value={s.visitors} />
        <Stat label="הצבעות" value={s.votes} sub={`${percent(s.votes, s.visitors)} מהמבקרים`} />
        <Stat label="כן" value={s.yes} sub={percent(s.yes, s.votes)} />
        <Stat label="אולי" value={s.maybe} sub={percent(s.maybe, s.votes)} />
        <Stat label="לא" value={s.no} sub={percent(s.no, s.votes)} />
        <Stat label="השאירו פרטים" value={s.contacts} sub={`${percent(s.contacts, s.votes)} מהמצביעים`} />
        <Stat label="ביקרו בדף ההסבר" value={s.aboutVisitors} />
        <Stat label="הצביעו אחרי דף ההסבר" value={s.votesAfterAbout} />
        <Stat
          label="כן/אולי: קראו הסבר מול לא קראו"
          value={`${percent(s.positiveAfterAbout, s.votesAfterAbout)} / ${percent(s.positiveWithoutAbout, s.votes - s.votesAfterAbout)}`}
        />
        {audience === 'supplier' && <Stat label="אישרו השתתפות עקרונית (לפי סטטוס)" value={s.committed} />}
      </div>
    </section>
  )
}

function Counts({ title, rows, empty }: { title: string; rows: CountRow[]; empty: string }) {
  const max = Math.max(1, ...rows.map((row) => row.count))
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4">
      <h2 className="font-bold text-stone-900">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-base text-stone-500">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-1.5 text-base">
          {rows.map((row) => (
            <li key={row.key}>
              <div className="flex justify-between gap-3">
                <span>{row.label}</span>
                <span className="tnum font-bold">{row.count}</span>
              </div>
              <div className="mt-0.5 h-1.5 rounded-full bg-stone-100">
                <div className="h-1.5 rounded-full bg-amber-500" style={{ width: `${(row.count / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/**
 * The exhibition demand check: how many suppliers and carpenters answered,
 * where they came from, what they want, why some do not, and the list of
 * people to call. A "yes" is interest only; a supplier counts as committed
 * once the operator marks it after a personal call. Reaching a goal opens
 * nothing: the decision to build the exhibition is made by hand.
 */
export default async function ExpoSurveyPage() {
  const data = await loadSurveyData()
  const open = expoSurveyOpen()

  if (!data.ready) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-bold text-stone-900">בדיקת ביקוש · תערוכת הנגרות</h1>
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-base text-amber-900">
          הטבלאות של בדיקת הביקוש עוד לא קיימות במסד הזה. צריך להחיל את המיגרציה 20261209150000_expo_survey.
        </p>
      </div>
    )
  }

  const summary = summarize(data.responses, data.events, data.targets)
  const progress = targetProgress(summary, data.responses)

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-stone-900">בדיקת ביקוש · תערוכת הנגרות</h1>
        <p className="mt-1 text-base text-stone-600">
          הדפים{' '}
          {open ? (
            <span className="font-bold text-emerald-700">פתוחים לציבור</span>
          ) : (
            <span className="font-bold text-stone-900">סגורים לציבור (EXPO_SURVEY_OPEN כבוי)</span>
          )}
          : <a className="underline" href="/expo/suppliers">/expo/suppliers</a> · <a className="underline" href="/expo/carpenters">/expo/carpenters</a> ·{' '}
          <a className="underline" href="/expo/about">/expo/about</a>. ההצבעות שלך כמנהל נשמרות כבדיקה ולא נספרות. מבקרים ייחודיים הם הערכה: דפדפן
          שנוקה או מכשיר שני נספרים פעמיים.
        </p>
      </div>

      <TargetsEditor
        rows={TARGET_KEYS.map((key) => ({ key, label: TARGET_LABELS[key], target: data.targets[key], current: progress[key] }))}
      />

      <div className="grid gap-4 md:grid-cols-2">
        <AudienceCard audience="supplier" s={summary.byAudience.supplier} />
        <AudienceCard audience="carpenter" s={summary.byAudience.carpenter} />
      </div>

      <section className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <h2 className="px-4 pt-4 font-bold text-stone-900">מקורות הגעה</h2>
        <p className="px-4 text-sm text-stone-500">ממוין לפי מי שהשאירו פרטים עם הסכמה: זה ה&quot;איכותי&quot;, לא מספר הכניסות.</p>
        {summary.channels.length === 0 ? (
          <p className="p-4 text-base text-stone-500">עוד אין כניסות.</p>
        ) : (
          <table className="mt-2 w-full text-base">
            <thead>
              <tr className="bg-stone-50 text-sm text-stone-500">
                {['ערוץ (source / medium)', 'מבקרים', 'הצבעות', 'כן+אולי', 'פרטים + הסכמה', 'מתעניינים', 'אישרו עקרונית'].map((label) => (
                  <th key={label} className="px-3 py-2 text-start font-semibold">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {summary.channels.map((row) => (
                <tr key={row.channel} className="border-t border-stone-100">
                  <td className="px-3 py-1.5 font-semibold" dir="auto">{row.channel}</td>
                  <td className="tnum px-3 py-1.5">{row.visitors}</td>
                  <td className="tnum px-3 py-1.5">{row.votes}</td>
                  <td className="tnum px-3 py-1.5">{row.positive}</td>
                  <td className="tnum px-3 py-1.5 font-bold">{row.contactsWithConsent}</td>
                  <td className="tnum px-3 py-1.5">{row.interested}</td>
                  <td className="tnum px-3 py-1.5">{row.committed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <Counts title="מה נגרים רוצים לראות" rows={summary.carpenterInterests} empty="עוד אין תשובות." />
        <Counts title="תחומי הפעילות של ספקים מתעניינים" rows={summary.supplierFields} empty="עוד אין תשובות." />
        <Counts title="למה נגרים לא מעוניינים" rows={summary.reasons.carpenter} empty="אין תשובות שליליות עם סיבה." />
        <Counts title="למה ספקים לא מעוניינים" rows={summary.reasons.supplier} empty="אין תשובות שליליות עם סיבה." />
      </div>

      <section className="rounded-xl border border-stone-200 bg-white p-4">
        <h2 className="font-bold text-stone-900">תשובות חופשיות והערות</h2>
        {summary.freeText.length === 0 ? (
          <p className="mt-2 text-base text-stone-500">עוד אין.</p>
        ) : (
          <ul className="mt-2 space-y-2 text-base">
            {summary.freeText.slice(0, 50).map((item, index) => (
              <li key={index} className="border-t border-stone-100 pt-2 first:border-t-0 first:pt-0">
                <span className="me-2 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-600">{AUDIENCE_LABEL[item.audience]}</span>
                {item.text}
              </li>
            ))}
          </ul>
        )}
      </section>

      <SurveyGroups rows={data.responses} templates={surveyGroupTemplates(`${siteUrl()}/expo/exhibit`)} signupOpen={expoExhibitorsOpen()} />

      <ResponsesTable rows={data.responses} />
    </div>
  )
}
