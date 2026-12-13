import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BadgeCheck, Clock3, UserX } from 'lucide-react'
import { utmFromParams, utmQuery } from '@/lib/expo-survey'
import { expoSurveyViewer } from '@/lib/expo-survey-server'
import { EntryChoice, EntryTracker } from '@/components/expo/EntryChoice'
import { ExpoFooter, ExpoHeader } from '@/components/expo/ExpoHeader'
import { ILLUSTRATION_NOTE, TOUR } from './content'
import { expoMetadata } from './page-meta'
import PreviewStrip from './PreviewStrip'

export const dynamic = 'force-dynamic'

export const metadata = expoMetadata(
  'תערוכת הנגרות הדיגיטלית · ספרו לנו מה דעתכם · NAGARIM B2B',
  'אנחנו בוחנים תערוכת נגרות דיגיטלית לנגרים ולספקים. שאלה אחת, בלי הרשמה ובלי התחייבות.'
)

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

const FACTS = [
  { icon: Clock3, title: 'שאלה אחת', text: 'לוחצים על תשובה, וזהו. השאר רשות.' },
  { icon: UserX, title: 'בלי הרשמה', text: 'לא צריך חשבון באתר כדי לענות.' },
  { icon: BadgeCheck, title: 'בלי התחייבות', text: 'זו בדיקת עניין בלבד. אפשר גם לענות "לא".' },
]

/**
 * The one link to send to both carpenters and suppliers: what the exhibition
 * is, then a door for each audience to its own question. Closed (404) until
 * EXPO_SURVEY_OPEN, except to the operator, like the other /expo pages.
 */
export default async function ExpoEntryPage({ searchParams }: PageProps) {
  const viewer = await expoSurveyViewer()
  if (!viewer.visible) notFound()
  const utm = utmFromParams(await searchParams)
  const tour = TOUR.filter((item) => ['/expo/1-door.webp', '/expo/2-map.webp', '/expo/3-stand.webp', '/expo/6-phones.webp'].includes(item.src))

  return (
    <div dir="rtl" className="min-h-screen bg-warm text-ink">
      <EntryTracker utm={utm} />
      {viewer.preview && <PreviewStrip />}
      <ExpoHeader audience={null} page="landing" utm={utm} />

      <div className="relative overflow-hidden bg-navy-deep text-white">
        <Image src="/expo/1-door.webp" alt="" fill priority sizes="100vw" className="object-cover opacity-15 sm:opacity-30" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(21,30,43,.72),rgba(21,30,43,.96))]" />
        <div className="relative mx-auto max-w-[1080px] px-5 pt-9 pb-8 sm:pt-14 sm:pb-12">
          <p className="text-[15px] font-extrabold text-[#F6BE3A]">תערוכת הנגרות הדיגיטלית של ישראל</p>
          <h1 className="mt-2.5 mb-4 max-w-[720px] text-[31px] leading-[1.12] font-extrabold sm:text-[46px]">
            תערוכת נגרות שלמה, מהטלפון ומהמחשב. הייתם באים?
          </h1>
          <p className="max-w-[620px] text-[17px] text-white/85 sm:text-[19px]">
            אנחנו בוחנים הקמה של תערוכה מקצועית דיגיטלית לענף הנגרות: ביתני ספקים, חידושים, הדגמות והרצאות קצרות, ופנייה ישירה
            מנגר לספק. בלי נסיעות, בלי דוכנים ובלי להפסיד יום עבודה.
          </p>
          <p className="mt-3 max-w-[620px] text-[17px] font-bold sm:text-[19px]">לפני שבונים, אנחנו שואלים אתכם. בחרו מי אתם:</p>
          <div className="mt-6 sm:mt-8">
            <EntryChoice utm={utm} />
          </div>
        </div>
      </div>

      <main>
        <section className="mx-auto max-w-[1080px] px-5 py-8 sm:py-11">
          <ul className="grid gap-2.5 sm:grid-cols-3 sm:gap-4">
            {FACTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-3.5 rounded-2xl border border-hair bg-white px-4.5 py-4">
                <span className="grid size-11 flex-none place-items-center rounded-xl bg-brand-soft text-brand-ink">
                  <Icon size={22} />
                </span>
                <span>
                  <b className="block text-lg text-navy">{title}</b>
                  <span className="mt-0.5 block text-[15px] text-muted">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto max-w-[1080px] px-5 pb-8 sm:pb-11">
          <h2 className="text-[25px] leading-tight font-extrabold text-navy sm:text-3xl">ככה זה אמור להיראות</h2>
          <p className="mt-2 text-[15px] font-bold text-brand-ink">{ILLUSTRATION_NOTE}</p>
          <ul className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
            {tour.map((item) => (
              <li key={item.src} className="overflow-hidden rounded-2xl border border-hair bg-white">
                <span className="block aspect-[4/3] bg-cover bg-top" style={{ backgroundImage: `url(${item.src})` }} role="img" aria-label={`${ILLUSTRATION_NOTE}: ${item.title}`} />
                <span className="block px-3 py-2.5 sm:px-4 sm:py-3">
                  <b className="block text-base text-navy sm:text-[17px]">{item.title}</b>
                  <span className="mt-0.5 block text-[13.5px] leading-snug text-muted sm:text-[14.5px]">{item.text}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[15.5px] text-muted">
            רוצים את כל הפרטים קודם?{' '}
            <Link href={`/expo/about${utmQuery(utm, { audience: 'carpenter' })}`} className="font-bold text-brand-ink underline">
              הסבר לנגרים
            </Link>
            {' · '}
            <Link href={`/expo/about${utmQuery(utm, { audience: 'supplier' })}`} className="font-bold text-brand-ink underline">
              הסבר לספקים
            </Link>
          </p>
        </section>

        <section className="mx-auto max-w-[1080px] px-5 pb-10">
          <div className="rounded-3xl bg-navy px-5 py-6 sm:px-8 sm:py-8">
            <h2 className="mb-4 text-[22px] font-extrabold text-white sm:text-[26px]">דקה אחת מכם עוזרת לנו להחליט</h2>
            <EntryChoice utm={utm} compact />
          </div>
        </section>
      </main>

      <ExpoFooter audience={null} page="landing" utm={utm} />
    </div>
  )
}
