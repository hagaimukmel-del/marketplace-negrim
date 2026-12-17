'use client'

import Link from 'next/link'
import { Plus } from 'lucide-react'
import type { Audience, Utm } from '@/lib/expo-survey'
import type { FaqItem } from '@/app/expo/content'
import { rememberUtm, track } from './expo-client'

/** Questions and answers as native disclosure widgets: keyboard and screen-reader friendly with no script. */
export default function ExpoFaq({ audience, items, utm }: { audience: Audience; items: FaqItem[]; utm: Utm }) {
  return (
    <div className="mt-5 overflow-hidden rounded-2xl border border-hair bg-white">
      {items.map(([question, answer, link], index) => (
        <details
          key={question}
          className="group border-b border-hair last:border-b-0"
          onToggle={(event) => {
            if ((event.currentTarget as HTMLDetailsElement).open) {
              track('expo_faq_opened', { audience, page: 'about', detail: `${audience}-${index + 1}`, utm: rememberUtm(utm) })
            }
          }}
        >
          <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4.5 text-[17.5px] font-extrabold text-navy [&::-webkit-details-marker]:hidden">
            {question}
            <span className="ms-auto grid size-8 flex-none place-items-center rounded-full bg-warm text-muted transition-transform group-open:rotate-45">
              <Plus size={18} />
            </span>
          </summary>
          <p className="max-w-3xl px-5 pb-4.5 text-[16.5px] text-muted">
            {answer}
            {link && (
              <>
                {' '}
                <Link href={link.href} className="font-bold text-brand-ink underline">
                  {link.label}
                </Link>
              </>
            )}
          </p>
        </details>
      ))}
    </div>
  )
}
