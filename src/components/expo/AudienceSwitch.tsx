'use client'

import Link from 'next/link'
import { utmQuery, type Audience, type Utm } from '@/lib/expo-survey'
import { rememberUtm, track } from './expo-client'

/** "אני ספק | אני נגר" at the top of the explanation page. */
export default function AudienceSwitch({ audience, utm }: { audience: Audience; utm: Utm }) {
  const tabs: [Audience, string][] = [
    ['supplier', 'אני ספק'],
    ['carpenter', 'אני נגר'],
  ]
  return (
    <nav aria-label="בחירת קהל" className="flex rounded-2xl border-[1.5px] border-hair bg-white p-1.5 sm:inline-flex">
      {tabs.map(([key, label]) => (
        <Link
          key={key}
          href={`/expo/about${utmQuery(utm, { audience: key })}`}
          scroll={false}
          aria-current={audience === key ? 'page' : undefined}
          onClick={() => key !== audience && track('expo_audience_selected', { audience: key, page: 'about', utm: rememberUtm(utm) })}
          className={`grid h-12 flex-1 place-items-center rounded-xl px-6 text-[17px] font-extrabold sm:flex-none ${
            audience === key ? 'bg-navy text-white' : 'text-muted hover:text-navy'
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}
