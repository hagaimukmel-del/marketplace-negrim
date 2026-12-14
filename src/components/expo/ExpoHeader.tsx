'use client'

import Link from 'next/link'
import { Clock } from 'lucide-react'
import Logo from '@/components/brand/Logo'
import type { Audience, SurveyPage, Utm } from '@/lib/expo-survey'
import { rememberUtm, track } from './expo-client'

/** The site's own logo, the event's name, and a plain "in planning" badge. No menu. */
export function ExpoHeader({ audience, page, utm }: { audience: Audience | null; page: SurveyPage; utm: Utm }) {
  return (
    <header className="border-b border-hair bg-white">
      <div className="mx-auto flex h-15 max-w-[1080px] items-center gap-3.5 px-5 sm:h-16">
        <Link href="/" aria-label="לאתר NAGARIM B2B" onClick={() => track('expo_main_site_clicked', { audience, page, detail: 'logo', utm: rememberUtm(utm) })}>
          <Logo size="sm" tagline="always" />
        </Link>
        <span className="hidden border-s border-hair ps-3.5 text-[15px] font-bold text-muted sm:block">תערוכת הנגרות הדיגיטלית של ישראל</span>
        <span className="ms-auto inline-flex items-center gap-1.5 rounded-full border border-brand-line bg-brand-soft px-3 py-1 text-[13.5px] font-bold whitespace-nowrap text-brand-ink">
          <Clock size={15} />
          בשלבי תכנון
        </span>
      </div>
    </header>
  )
}

export function ExpoFooter({ audience, page, utm }: { audience: Audience | null; page: SurveyPage; utm: Utm }) {
  return (
    <footer className="mt-4 border-t border-hair py-6 pb-10 text-[14.5px] text-faint">
      <div className="mx-auto flex max-w-[1080px] flex-wrap justify-between gap-4 px-5">
        <span>NAGARIM B2B · התערוכה נמצאת בשלבי תכנון ועדיין לא נקבע לה מועד</span>
        <span>
          <Link href="/terms#privacy" className="underline">
            מדיניות פרטיות
          </Link>
          {' · '}
          <Link href="/" className="underline" onClick={() => track('expo_main_site_clicked', { audience, page, detail: 'footer', utm: rememberUtm(utm) })}>
            לאתר NAGARIM B2B
          </Link>
        </span>
      </div>
    </footer>
  )
}
