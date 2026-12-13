'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { ENTRY_DETAIL, utmQuery, type Audience, type Utm } from '@/lib/expo-survey'
import { rememberUtm, track } from './expo-client'

/** Records one view of the shared entry page (/expo). It has no audience, so it never counts as either side's visitor. */
export function EntryTracker({ utm }: { utm: Utm }) {
  useEffect(() => {
    track('expo_landing_view', { audience: null, page: 'landing', detail: ENTRY_DETAIL, utm: rememberUtm(utm) })
  }, [utm])
  return null
}

const CHOICES: Record<Audience, { path: string; who: string; question: string; text: string; cta: string; image: string }> = {
  carpenter: {
    path: '/expo/carpenters',
    who: 'אני נגר/ית',
    question: 'הייתם מבקרים בתערוכה?',
    text: 'ספקים, חידושים, הדגמות והרצאות, מהטלפון ובזמן שנוח לכם.',
    cta: 'לשאלה לנגרים',
    image: '/expo/hero-dusk.webp',
  },
  supplier: {
    path: '/expo/suppliers',
    who: 'אני ספק',
    question: 'הייתם מציגים בתערוכה?',
    text: 'ביתן דיגיטלי ממותג ופניות ישירות מנגרים, בלי הובלות ובלי דוכן.',
    cta: 'לשאלה לספקים',
    image: '/expo/hero-hardware.webp',
  },
}

/** The two doors of the entry page: each audience goes to its own question, carrying the campaign source. */
export function EntryChoice({ utm, compact = false }: { utm: Utm; compact?: boolean }) {
  const order: Audience[] = ['carpenter', 'supplier']
  return (
    <div className="grid gap-3.5 sm:grid-cols-2 sm:gap-5">
      {order.map((audience) => {
        const choice = CHOICES[audience]
        return (
          <Link
            key={audience}
            href={`${choice.path}${utmQuery(utm)}`}
            onClick={() => track('expo_audience_selected', { audience, page: 'landing', detail: ENTRY_DETAIL, utm: rememberUtm(utm) })}
            className="group flex overflow-hidden rounded-2xl border border-hair bg-white text-ink shadow-[0_10px_30px_-18px_rgba(21,30,43,.55)] transition hover:border-brand-line hover:shadow-[0_14px_34px_-16px_rgba(21,30,43,.6)]"
          >
            {!compact && (
              <span
                aria-hidden
                className="w-[30%] flex-none bg-cover bg-center sm:w-[36%]"
                style={{ backgroundImage: `url(${choice.image})` }}
              />
            )}
            <span className="flex flex-1 flex-col px-4.5 py-4 sm:px-5.5 sm:py-5">
              <span className="text-[15px] font-extrabold text-brand-ink">{choice.who}</span>
              <span className="mt-0.5 text-[21px] leading-tight font-extrabold text-navy sm:text-2xl">{choice.question}</span>
              {!compact && <span className="mt-1.5 text-[15px] text-muted sm:text-base">{choice.text}</span>}
              <span className="mt-3.5 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-[16.5px] font-extrabold text-[#1A1205] group-hover:bg-brand-hover sm:self-start">
                {choice.cta}
                <ArrowLeft size={18} />
              </span>
            </span>
          </Link>
        )
      })}
    </div>
  )
}
