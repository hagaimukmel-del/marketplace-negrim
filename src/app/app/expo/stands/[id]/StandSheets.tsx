'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Bookmark, Check, FileText, Mail, X } from 'lucide-react'
import QuoteRequest from '@/components/app/QuoteRequest'
import type { StandView, VisitItem } from '@/lib/expo-visit'
import { PLAIN, PRIMARY, VideoPlayer } from './parts'

export type Ask = { kind: 'quote' | 'email'; item: VisitItem | null }

/** What the supplier gets with a request; matches sendSupplierQuestion() in lib/supplier-question-server.ts. */
const SHARED = 'הספק יקבל את שם הנגרייה, איש הקשר, הטלפון, העיר והמייל המאושר שלכם, כדי לחזור אליכם.'

/** From the bottom on a phone, a dialog on a computer. */
function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current()
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      before?.focus?.()
    }
  }, [])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(15,20,28,.5)] md:items-center md:p-6" onClick={onClose}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[90dvh] w-full overflow-y-auto rounded-t-[22px] bg-white outline-none md:w-[560px] md:rounded-3xl"
      >
        <button type="button" onClick={onClose} aria-label="סגירה" className="absolute end-3 top-3 z-10 grid h-11 w-11 place-items-center rounded-full bg-white/95 text-navy shadow">
          <X size={20} />
        </button>
        {children}
      </div>
    </div>
  )
}

/** One item in full: the video or image, the text, and what to do about it. */
export function ItemSheet({
  item,
  stand,
  saved,
  onClose,
  onSave,
  onAsk,
  onVideo,
  onQuoteSent,
}: {
  item: VisitItem
  stand: StandView
  saved: boolean
  onClose: () => void
  onSave: () => void
  onAsk: (kind: Ask['kind']) => void
  onVideo: () => void
  onQuoteSent: () => void
}) {
  const quoteButton = (open: () => void) => (
    <button type="button" onClick={open} className={`${PRIMARY} w-full`}>
      <FileText size={18} aria-hidden /> בקשת הצעת מחיר
    </button>
  )
  const more = item.video && item.images.length > 1 ? item.images : item.images.slice(1)
  return (
    <Sheet label={item.title} onClose={onClose}>
      {item.video ? (
        <VideoPlayer video={item.video} poster={item.images[0] ?? null} title={item.title} onPlay={onVideo} />
      ) : item.images[0] ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.images[0]} alt="" className="max-h-[46dvh] w-full bg-wood-soft object-contain" />
      ) : (
        <div className="h-12" />
      )}
      <div className="grid gap-3 p-5">
        <h2 className="m-0 break-words text-[22px] font-extrabold leading-tight text-navy">{item.title}</h2>
        {item.whatNew && <p className="m-0 break-words text-[16px] font-semibold text-brand-ink">{item.whatNew}</p>}
        {item.explainer && <p className="m-0 whitespace-pre-line break-words text-[16px] leading-relaxed text-ink">{item.explainer}</p>}
        {more.length > 0 && (
          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
            {more.map((url) => (
              <li key={url}>
                <a href={url} target="_blank" rel="noreferrer" aria-label="תמונה בגודל מלא">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" loading="lazy" className="aspect-square w-full rounded-xl border border-hair object-cover" />
                </a>
              </li>
            ))}
          </ul>
        )}
        {item.quote && item.productId && stand.mode === 'visitor' ? (
          <QuoteRequest
            product={{ id: item.productId, name: item.title, unit: item.quote.unit }}
            offer={{ supplierId: stand.supplier.id, supplierName: stand.supplier.name, packLabel: item.quote.packLabel, packQty: item.quote.packQty }}
            minQty={item.quote.minQty}
            privacyNote={SHARED}
            onSent={onQuoteSent}
            trigger={quoteButton}
          />
        ) : (
          quoteButton(() => onAsk('quote'))
        )}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => onAsk('email')} className={PLAIN}>
            <Mail size={18} aria-hidden /> פרטים במייל
          </button>
          <button type="button" onClick={onSave} aria-pressed={saved} className={PLAIN}>
            <Bookmark size={18} aria-hidden className={saved ? 'fill-brand text-brand' : ''} /> {saved ? 'נשמר' : 'שמירה'}
          </button>
        </div>
      </div>
    </Sheet>
  )
}

/** The two requests that tell the supplier who is asking, and say so before sending. */
export function AskSheet({ ask, stand, onClose }: { ask: Ask; stand: StandView; onClose: () => void }) {
  const [note, setNote] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<{ text: string; verify: boolean } | null>(null)
  const preview = stand.mode === 'preview'
  const quote = ask.kind === 'quote'
  const title = quote ? 'בקשת הצעת מחיר' : 'שלחו לי פרטים במייל'

  const send = async () => {
    setState('sending')
    setError(null)
    try {
      const response = await fetch(`/api/app/expo/stands/${stand.id}/request`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind: ask.kind, itemId: ask.item?.id ?? null, note }),
      })
      const result = (await response.json().catch(() => ({}))) as { error?: string; code?: string }
      if (!response.ok) {
        setError({ text: result.error ?? 'הבקשה לא נשלחה. נסו שוב', verify: result.code === 'verify_email' })
        setState('idle')
        return
      }
      setState('sent')
    } catch {
      setError({ text: 'הבקשה לא נשלחה. בדקו את החיבור ונסו שוב', verify: false })
      setState('idle')
    }
  }

  return (
    <Sheet label={title} onClose={onClose}>
      <div className="grid gap-3 p-5">
        <h2 className="m-0 pe-12 text-[21px] font-extrabold text-navy">{title}</h2>
        {state === 'sent' ? (
          <div className="grid justify-items-center gap-2 py-4 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-ok-soft text-ok">
              <Check size={26} strokeWidth={2.4} aria-hidden />
            </span>
            <b className="text-[18px]">{quote ? `הבקשה נשלחה ל${stand.supplier.name}` : 'המייל בדרך אליכם'}</b>
            <p className="m-0 max-w-[38ch] text-[15px] text-muted">
              {quote ? 'הספק יענה לכם בהודעה באתר, בטלפון או במייל.' : `גם ${stand.supplier.name} קיבל את הפרטים שלכם ויכול לחזור אליכם.`}
            </p>
            <button type="button" onClick={onClose} className={`${PLAIN} mt-1`}>
              חזרה לביתן
            </button>
          </div>
        ) : (
          <>
            <p className="m-0 break-words text-[16px]">
              <b>{ask.item?.title ?? 'כל הביתן'}</b> <span className="text-muted">· {stand.supplier.name}</span>
            </p>
            {quote ? (
              <label className="grid gap-1">
                <span className="text-[14.5px] font-semibold">מה צריך? כמות, מידות, לאן ומתי</span>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} maxLength={600} className="rounded-xl border-[1.5px] border-hair px-3 py-2 text-[16px]" />
              </label>
            ) : (
              <p className="m-0 text-[15.5px] text-ink">נשלח לכתובת המייל שלכם את פרטי הביתן, הפריטים והקטלוגים.</p>
            )}
            <p className="m-0 rounded-xl bg-warm px-3 py-2.5 text-[14px] text-muted">{SHARED}</p>
            {error && (
              <p role="alert" className="m-0 rounded-xl bg-red-50 p-3 text-[15px] text-red-800">
                {error.text}{' '}
                {error.verify && (
                  <Link href="/app/account" className="font-bold underline">
                    לאישור המייל
                  </Link>
                )}
              </p>
            )}
            <button type="button" onClick={send} disabled={preview || state === 'sending'} className={PRIMARY}>
              {preview ? 'תצוגה מקדימה, לא נשלח' : state === 'sending' ? 'שולח…' : quote ? 'שליחה לספק' : 'שלחו לי'}
            </button>
          </>
        )}
      </div>
    </Sheet>
  )
}
