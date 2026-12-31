import Image from 'next/image'
import Link from 'next/link'
import { BookOpen, MessageCircle, PlayCircle, Search, Sparkles, Store, Users } from 'lucide-react'
import { utmQuery, type Audience, type Utm } from '@/lib/expo-survey'
import VoteBox from '@/components/expo/VoteBox'
import ExpoTracker from '@/components/expo/ExpoTracker'
import { ExpoFooter, ExpoHeader } from '@/components/expo/ExpoHeader'
import { ILLUSTRATION_NOTE, LANDING } from './content'
import PreviewStrip from './PreviewStrip'

const ICONS = { store: Store, sparkles: Sparkles, message: MessageCircle, book: BookOpen, search: Search, users: Users, play: PlayCircle }

/** One landing page, for suppliers or for carpenters: same layout, their own words. */
export default function ExpoLanding({ audience, utm, preview }: { audience: Audience; utm: Utm; preview: boolean }) {
  const content = LANDING[audience]
  const aboutHref = `/expo/about${utmQuery(utm, { audience })}`

  return (
    <div dir="rtl" className="min-h-screen bg-warm text-ink">
      <ExpoTracker audience={audience} page="landing" utm={utm} />
      {preview && <PreviewStrip />}
      <ExpoHeader audience={audience} page="landing" utm={utm} />

      <div className="relative overflow-hidden bg-navy-deep text-white">
        <Image src={content.heroImage} alt="" fill priority sizes="100vw" className="object-cover opacity-30 sm:opacity-40" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(21,30,43,.7),rgba(21,30,43,.95))] sm:bg-[linear-gradient(270deg,rgba(21,30,43,.96)_0%,rgba(21,30,43,.82)_45%,rgba(21,30,43,.35)_100%)]" />
        <div className="relative mx-auto max-w-[1080px] px-5 pt-9 pb-10 sm:pt-14 sm:pb-15">
          <p className="text-[15px] font-extrabold text-[#F6BE3A]">
            <span className="me-1.5 text-white">{audience === 'supplier' ? '(ספקים)' : '(נגרים)'}</span>
            תערוכת הנגרות הדיגיטלית של ישראל
          </p>
          <h1 className="mt-2.5 mb-4 max-w-[640px] text-[31px] leading-[1.12] font-extrabold sm:text-[44px]">{content.hero}</h1>
          <p className="max-w-[560px] text-[17px] text-white/85 sm:text-[19px]">{content.intro}</p>
          <p className="mt-3 max-w-[560px] text-[17px] font-bold sm:text-[19px]">{content.strong}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#vote" className="inline-flex h-13.5 w-full items-center justify-center rounded-2xl bg-brand px-6 text-[17.5px] font-extrabold text-[#1A1205] shadow-[0_8px_22px_-10px_rgba(242,154,18,.9)] sm:w-auto">
              ספרו לנו מה דעתכם
            </a>
            <Link href={aboutHref} className="inline-flex h-13.5 w-full items-center justify-center rounded-2xl border-[1.5px] border-white/30 bg-white/10 px-6 text-[17.5px] font-extrabold sm:w-auto">
              {audience === 'supplier' ? 'איך זה יעבוד?' : 'איך זה ייראה?'}
            </Link>
          </div>
        </div>
      </div>

      <main>
        <section className="mx-auto max-w-[1080px] px-5 py-9 sm:py-13">
          <h2 className="text-[25px] leading-tight font-extrabold text-navy sm:text-3xl">{content.benefitsTitle}</h2>
          <div className="mt-6 grid items-start gap-4 sm:grid-cols-[1fr_1.25fr] sm:gap-5.5">
            <ul className="grid grid-cols-2 gap-2.5 sm:gap-4">
              {content.benefits.map((item) => {
                const Icon = ICONS[item.icon]
                return (
                  <li key={item.title} className="rounded-2xl border border-hair bg-white p-3.5 sm:p-5">
                    <span className="mb-3 grid size-11.5 place-items-center rounded-xl bg-brand-soft text-brand-ink">
                      <Icon size={22} />
                    </span>
                    <b className="block text-base text-navy sm:text-lg">{item.title}</b>
                    <span className="mt-1 block text-sm text-muted sm:text-[15.5px]">{item.text}</span>
                  </li>
                )
              })}
            </ul>
            <figure className="overflow-hidden rounded-2xl border border-hair bg-white">
              <picture>
                <source media="(max-width: 640px)" srcSet={content.illustration.phoneSrc} />
                <img
                  src={content.illustration.src}
                  alt={`${ILLUSTRATION_NOTE}: ${content.illustration.caption}`}
                  width={content.illustration.width}
                  height={content.illustration.height}
                  loading="lazy"
                  className="block h-auto w-full"
                />
              </picture>
              <figcaption className="px-4 py-2.5 text-sm font-semibold text-faint">
                {ILLUSTRATION_NOTE}: {content.illustration.caption}
              </figcaption>
            </figure>
          </div>
        </section>

        <section id="vote" className="mx-auto max-w-[1080px] scroll-mt-4 px-5 pb-10">
          <VoteBox audience={audience} page="landing" question={content.question} utm={utm} more={{ href: aboutHref, label: content.more }} />
        </section>
      </main>

      <ExpoFooter audience={audience} page="landing" utm={utm} />
    </div>
  )
}
