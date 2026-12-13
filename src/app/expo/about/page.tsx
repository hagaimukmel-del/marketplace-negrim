import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight, Sparkles } from 'lucide-react'
import { isAudience, utmFromParams, utmQuery } from '@/lib/expo-survey'
import { expoSurveyViewer } from '@/lib/expo-survey-server'
import VoteBox from '@/components/expo/VoteBox'
import ExpoTracker from '@/components/expo/ExpoTracker'
import ExpoFaq from '@/components/expo/ExpoFaq'
import AudienceSwitch from '@/components/expo/AudienceSwitch'
import { ExpoFooter, ExpoHeader } from '@/components/expo/ExpoHeader'
import { ABOUT_INTRO, FAQ, GETS, ILLUSTRATION_NOTE, LANDING, TOUR } from '../content'
import { expoMetadata } from '../page-meta'
import PreviewStrip from '../PreviewStrip'

export const dynamic = 'force-dynamic'

export const metadata = expoMetadata('איך תערוכת הנגרות תעבוד? · NAGARIM B2B', ABOUT_INTRO)

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/**
 * The full explanation, for whoever wants to know more before voting. Opens on
 * the audience the visitor came from (?audience=), carries their UTM source
 * through every link, and ends with the same vote, which updates the same row.
 */
export default async function AboutPage({ searchParams }: PageProps) {
  const viewer = await expoSurveyViewer()
  if (!viewer.visible) notFound()
  const params = await searchParams
  const audience = isAudience(params.audience) ? params.audience : 'carpenter'
  const utm = utmFromParams(params)
  const gets = GETS[audience]
  const landingHref = `/expo/${audience === 'supplier' ? 'suppliers' : 'carpenters'}${utmQuery(utm)}`
  const landingLabel = audience === 'supplier' ? 'חזרה לדף הספקים' : 'חזרה לדף הנגרים'

  return (
    <div dir="rtl" className="min-h-screen bg-warm text-ink">
      <ExpoTracker audience={audience} page="about" utm={utm} />
      {viewer.preview && <PreviewStrip />}
      <ExpoHeader audience={audience} page="about" utm={utm} />

      <main>
        <section className="mx-auto max-w-[1080px] px-5 pt-8 pb-5 sm:pt-12">
          <AudienceSwitch audience={audience} utm={utm} />
          <p className="mt-6.5 text-[15px] font-extrabold text-brand-ink">תערוכת הנגרות הדיגיטלית של ישראל</p>
          <h1 className="mt-1.5 text-[30px] leading-tight font-extrabold text-navy sm:text-[38px]">תערוכת הנגרות מגיעה אליכם</h1>
          <p className="mt-2 max-w-[680px] text-[17px] text-muted sm:text-lg">{ABOUT_INTRO}</p>
        </section>

        <section className="mx-auto max-w-[1080px] px-5 py-6 sm:py-8">
          <h2 className="text-[25px] font-extrabold text-navy sm:text-3xl">{gets.title}</h2>
          <ol className="mt-5 grid gap-3.5 sm:grid-cols-2">
            {gets.items.map(([title, text], index) => (
              <li key={title} className="flex gap-3.5 rounded-2xl border border-hair bg-white px-5 py-4.5">
                <span className="grid size-9 flex-none place-items-center rounded-xl bg-navy font-extrabold text-white">{index + 1}</span>
                <div>
                  <b className="block text-lg text-navy">{title}</b>
                  <span className="mt-0.5 block text-[15.5px] text-muted">{text}</span>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto max-w-[1080px] px-5 py-6 sm:py-8">
          <h2 className="text-[25px] font-extrabold text-navy sm:text-3xl">ככה זה ייראה</h2>
          <p className="mt-3.5 flex items-center gap-2 text-[15px] font-bold text-brand-ink">
            <Sparkles size={18} />
            {ILLUSTRATION_NOTE}. לחצו על תמונה להגדלה.
          </p>
          <ul className="mt-5 grid gap-4 sm:grid-cols-3">
            {TOUR.map((item) => (
              <li key={item.src} className="overflow-hidden rounded-2xl border border-hair bg-white">
                <a href={item.src} target="_blank" rel="noopener" aria-label={`${item.title}: ${ILLUSTRATION_NOTE}, בגודל מלא`}>
                  <span className="relative block aspect-[16/10] bg-cover bg-top" style={{ backgroundImage: `url(${item.src})` }}>
                    <span className="absolute top-2.5 start-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[13px] font-extrabold text-navy">{item.step}</span>
                  </span>
                </a>
                <div className="px-4 py-3.5">
                  <b className="block text-[17.5px] text-navy">{item.title}</b>
                  <span className="mt-0.5 block text-[15px] text-muted">{item.text}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto max-w-[1080px] px-5 py-6 sm:py-8">
          <h2 className="text-[25px] font-extrabold text-navy sm:text-3xl">{audience === 'supplier' ? 'שאלות ותשובות לספקים' : 'שאלות ותשובות לנגרים'}</h2>
          <ExpoFaq audience={audience} items={FAQ[audience]} utm={utm} />
        </section>

        <section id="vote" className="mx-auto max-w-[1080px] scroll-mt-4 px-5 pt-4 pb-10">
          <VoteBox key={audience} audience={audience} page="about" question={LANDING[audience].aboutQuestion} utm={utm} />
          <Link href={landingHref} className="mt-4 inline-flex items-center gap-1.5 font-bold text-brand-ink underline">
            <ArrowRight size={16} />
            {landingLabel}
          </Link>
        </section>
      </main>

      <ExpoFooter audience={audience} page="about" utm={utm} />
    </div>
  )
}
