'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

const SITE = 'https://nagarimb2b.com'

/** Ready links to send, each tagged with its channel so the report shows where answers came from. */
const LINKS: { label: string; path: string }[] = [
  { label: 'וואטסאפ (לנגרים ולספקים)', path: '/expo?utm_source=whatsapp&utm_medium=direct&utm_campaign=expo_check' },
  { label: 'קבוצת פייסבוק', path: '/expo?utm_source=facebook&utm_medium=group&utm_campaign=expo_check' },
  { label: 'מייל', path: '/expo?utm_source=email&utm_medium=direct&utm_campaign=expo_check' },
  { label: 'ישר לספקים (שיחה אישית)', path: '/expo/suppliers?utm_source=whatsapp&utm_medium=personal&utm_campaign=expo_check' },
  { label: 'ישר לנגרים', path: '/expo/carpenters?utm_source=whatsapp&utm_medium=direct&utm_campaign=expo_check' },
]

export default function ShareLinks({ entry }: { entry: { visitors: number; toSupplier: number; toCarpenter: number } }) {
  const [copied, setCopied] = useState<string | null>(null)

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(url)
      setTimeout(() => setCopied(null), 1800)
    } catch {
      // Clipboard blocked: the link is still visible to select by hand.
    }
  }

  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4">
      <h2 className="font-bold text-stone-900">קישורים לשליחה</h2>
      <p className="mt-1 text-sm text-stone-500">
        דף הכניסה <span dir="ltr">/expo</span> מסביר את התערוכה ושולח כל אחד לשאלה שלו. כל קישור מסומן בערוץ, כדי שהטבלה &quot;מקורות הגעה&quot; תראה מאיפה הגיעו.
      </p>
      <ul className="mt-3 space-y-2">
        {LINKS.map((link) => {
          const url = SITE + link.path
          return (
            <li key={link.path} className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-2 first:border-t-0 first:pt-0">
              <span className="w-full text-base font-semibold text-stone-800 sm:w-52">{link.label}</span>
              <code dir="ltr" className="min-w-0 flex-1 truncate rounded bg-stone-50 px-2 py-1 text-xs text-stone-600">
                {url}
              </code>
              <button
                type="button"
                onClick={() => copy(url)}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-sm font-semibold text-stone-700 hover:bg-stone-50"
              >
                {copied === url ? <Check size={14} /> : <Copy size={14} />}
                {copied === url ? 'הועתק' : 'העתק'}
              </button>
            </li>
          )
        })}
      </ul>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 border-t border-stone-100 pt-3 text-base">
        <span>
          נכנסו לדף הכניסה: <b className="tnum">{entry.visitors}</b>
        </span>
        <span>
          בחרו &quot;אני נגר&quot;: <b className="tnum">{entry.toCarpenter}</b>
        </span>
        <span>
          בחרו &quot;אני ספק&quot;: <b className="tnum">{entry.toSupplier}</b>
        </span>
      </div>
    </section>
  )
}
