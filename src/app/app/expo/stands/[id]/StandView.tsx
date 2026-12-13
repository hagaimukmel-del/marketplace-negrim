'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Bookmark, Building2, ChevronRight, ExternalLink, FileText, Gift, Mail, MapPin, MessageCircle, Phone, Sparkles } from 'lucide-react'
import { EXPO_TITLE, type ExpoClientEvent } from '@/lib/expo'
import type { StandView as Stand, VisitItem } from '@/lib/expo-visit'
import { telUrl, whatsappUrl } from '@/lib/phone'
import { AskSheet, ItemSheet, type Ask } from './StandSheets'
import { CARD, Catalogs, ItemCard, PLAIN, PRIMARY, VideoPlayer, WHATSAPP } from './parts'

/** How many items show before "הצגת כל הפריטים". */
const FIRST_ITEMS = 6

/**
 * The stand as a carpentry walks up to it: sign, what is new, a demonstration,
 * catalogues, and how to reach the supplier. A block with nothing in it is not
 * drawn. In a preview the buttons show but send and count nothing.
 */
export default function StandView({ stand }: { stand: Stand }) {
  const { supplier, items } = stand
  const preview = stand.mode === 'preview'
  const [openId, setOpenId] = useState<string | null>(null)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [saved, setSaved] = useState<Set<string>>(() => new Set([...(stand.saved ? ['stand'] : []), ...items.filter((i) => i.saved).map((i) => i.id)]))
  const [notice, setNotice] = useState<string | null>(null)

  const api = `/api/app/expo/stands/${stand.id}`
  const track = (kind: ExpoClientEvent, itemId?: string) => {
    if (preview) return
    try {
      navigator.sendBeacon(`${api}/event`, new Blob([JSON.stringify({ kind, itemId })], { type: 'application/json' }))
    } catch {
      // Counting is a nicety; the action goes ahead either way.
    }
  }

  const toggleSave = async (itemId: string | null) => {
    if (preview) {
      setNotice('זו תצוגה מקדימה. השמירה עובדת לנגריות')
      return
    }
    const key = itemId ?? 'stand'
    const on = !saved.has(key)
    const flip = (to: boolean) =>
      setSaved((current) => {
        const next = new Set(current)
        if (to) next.add(key)
        else next.delete(key)
        return next
      })
    flip(on)
    try {
      const response = await fetch(`${api}/save`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ itemId, on }),
      })
      if (!response.ok) throw new Error('save failed')
      setNotice(on ? 'נשמר אצלכם. הספק לא רואה מי שמר' : 'הוסר מהשמורים')
    } catch {
      flip(!on)
      setNotice('לא נשמר. נסו שוב')
    }
  }

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 3500)
    return () => clearTimeout(timer)
  }, [notice])

  const openItem = (item: VisitItem) => {
    setOpenId(item.id)
    track('item_view', item.id)
  }
  const opened = items.find((item) => item.id === openId) ?? null
  const demo = items.find((item) => item.video) ?? null
  const shown = showAll ? items : items.slice(0, FIRST_ITEMS)

  const whatsapp = whatsappUrl(supplier.contact?.whatsapp, `שלום, הגעתי מהביתן שלכם ב${EXPO_TITLE}.`)
  const call = telUrl(supplier.contact?.phone)
  const standSaved = saved.has('stand')
  const bookmark = standSaved ? 'fill-brand text-brand' : ''
  const catalogs = <Catalogs catalogs={stand.catalogs} onOpen={() => track('catalog_view')} />

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 pb-20 md:pb-0">
      {preview && (
        <p className="m-0 rounded-xl border border-brand-line bg-brand-soft px-4 py-2.5 text-[14.5px] font-semibold text-attn">
          תצוגה מקדימה: כך נגרייה תראה את הביתן. הכפתורים כאן לא שולחים ולא נספרים.
          {!stand.ready && ' הביתן עוד לא מוכן, ולכן עדיין לא מופיע לנגריות.'}
        </p>
      )}

      <nav aria-label="מיקום בתערוכה" className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[14.5px]">
        <Link href="/app/expo" className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-hair bg-white pe-4 ps-2.5 font-bold text-navy hover:border-wood">
          <ChevronRight size={18} aria-hidden /> חזרה לתערוכה
        </Link>
        {stand.booth && <span className="tnum rounded-full bg-navy px-3 py-1 font-bold text-white">{stand.booth}</span>}
        <span className="text-muted">{EXPO_TITLE}</span>
      </nav>

      {/* The sign */}
      <section className={`${CARD} overflow-hidden`}>
        <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <div className="order-2 grid content-center gap-3.5 p-5 md:order-1 md:p-8">
            <div className="flex items-center gap-3.5">
              <span className="grid h-[76px] w-[76px] shrink-0 place-items-center overflow-hidden rounded-2xl border border-hair bg-white p-1.5 text-muted">
                {supplier.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={supplier.logoUrl} alt="" className="h-full w-full object-contain" />
                ) : (
                  <Building2 size={32} aria-hidden />
                )}
              </span>
              <div className="min-w-0">
                <h1 className="m-0 text-balance break-words text-[26px] font-extrabold leading-tight text-navy md:text-[32px]">{supplier.name}</h1>
                {stand.live && (
                  <span className="mt-1 inline-flex items-center gap-1.5 text-[14px] font-bold text-ok-ink">
                    <span className="h-2 w-2 rounded-full bg-ok" aria-hidden /> פעיל בתערוכה
                  </span>
                )}
              </div>
            </div>
            {stand.tagline && <p className="m-0 text-balance break-words text-[19px] font-bold leading-snug text-brand-ink">{stand.tagline}</p>}
            {supplier.about && <p className="m-0 line-clamp-6 whitespace-pre-line break-words text-[16px] leading-relaxed text-ink">{supplier.about}</p>}
          </div>
          <div className="order-1 bg-gradient-to-br from-[#E9D9C3] via-wood-soft to-[#D9C1A0] md:order-2 md:min-h-[360px]">
            {stand.heroUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={stand.heroUrl} alt={`הביתן של ${supplier.name}`} fetchPriority="high" className="h-[220px] w-full object-cover sm:h-[300px] md:h-full md:max-h-[460px]" />
            ) : (
              <div className="h-24 md:h-full" />
            )}
          </div>
        </div>
        {stand.offer && (
          <div className="flex items-center gap-3.5 border-t border-brand-line bg-brand-soft px-5 py-4 md:px-8">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-navy">
              <Gift size={22} aria-hidden />
            </span>
            <p className="m-0 min-w-0 break-words text-[16.5px] leading-snug text-ink">
              <b className="block text-[14px] text-brand-ink">הצעה מיוחדת לתערוכה</b>
              {stand.offer}
            </p>
          </div>
        )}
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-7">
          {items.length > 0 && (
            <section aria-labelledby="new-here">
              <h2 id="new-here" className="m-0 mb-3 flex items-center gap-2 text-[22px] font-extrabold text-navy">
                <Sparkles size={21} className="text-brand" aria-hidden /> חידושים בביתן
              </h2>
              <ul className={`m-0 grid list-none gap-4 p-0 ${items.length > 1 ? 'sm:grid-cols-2' : ''}`}>
                {shown.map((item) => (
                  <ItemCard key={item.id} item={item} saved={saved.has(item.id)} onOpen={() => openItem(item)} onSave={() => toggleSave(item.id)} />
                ))}
              </ul>
              {!showAll && items.length > FIRST_ITEMS && (
                <button type="button" onClick={() => setShowAll(true)} className={`${PLAIN} mt-4 w-full`}>
                  הצגת כל {items.length} הפריטים
                </button>
              )}
            </section>
          )}

          {demo?.video && (
            <section aria-labelledby="demo">
              <h2 id="demo" className="m-0 mb-3 text-[22px] font-extrabold text-navy">הדגמה קצרה</h2>
              <div className={`${CARD} overflow-hidden`}>
                <VideoPlayer video={demo.video} poster={demo.images[0] ?? null} title={demo.title} onPlay={() => track('video_play', demo.id)} />
                <p className="m-0 break-words px-5 py-3.5 text-[16px] font-bold text-navy">{demo.title}</p>
              </div>
            </section>
          )}

          {stand.gallery.length > 0 && (
            <section aria-labelledby="gallery">
              <h2 id="gallery" className="m-0 mb-3 text-[22px] font-extrabold text-navy">מהביתן</h2>
              <ul className="m-0 grid list-none grid-cols-2 gap-2.5 p-0 sm:grid-cols-3">
                {stand.gallery.map((url) => (
                  <li key={url} className="overflow-hidden rounded-2xl border border-hair bg-wood-soft">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Beside the items on a wide screen; right under the sign on a phone */}
        <aside className="order-first grid grid-cols-[minmax(0,1fr)] gap-4 lg:sticky lg:top-[90px] lg:order-none">
          <section className={`${CARD} grid gap-3 p-5`} aria-label="יצירת קשר עם הספק">
            <div className="grid gap-1">
              <h2 className="m-0 text-[18px] font-extrabold text-navy">דברו עם הספק</h2>
              {supplier.city && (
                <span className="inline-flex items-center gap-1.5 text-[14.5px] text-muted">
                  <MapPin size={15} aria-hidden /> {supplier.city}
                </span>
              )}
            </div>
            <button type="button" onClick={() => setAsk({ kind: 'quote', item: null })} className={PRIMARY}>
              <FileText size={18} aria-hidden /> בקשת הצעת מחיר
            </button>
            {(whatsapp || call) && (
              <div className={`grid gap-2 ${whatsapp && call ? 'grid-cols-2' : ''}`}>
                {whatsapp && (
                  <a href={whatsapp} target="_blank" rel="noreferrer" onClick={() => track('whatsapp')} className={WHATSAPP}>
                    <MessageCircle size={18} aria-hidden /> וואטסאפ
                  </a>
                )}
                {call && (
                  <a href={call} onClick={() => track('call')} aria-label={`שיחה לספק, ${supplier.contact?.phone}`} className={PLAIN}>
                    <Phone size={17} aria-hidden /> שיחה
                  </a>
                )}
              </div>
            )}
            <button type="button" onClick={() => setAsk({ kind: 'email', item: null })} className={PLAIN}>
              <Mail size={18} aria-hidden /> שלחו לי פרטים במייל
            </button>
            <button type="button" onClick={() => toggleSave(null)} aria-pressed={standSaved} className={`${PLAIN} max-md:hidden`}>
              <Bookmark size={18} aria-hidden className={bookmark} /> {standSaved ? 'נשמר' : 'שמירה'}
            </button>
            {stand.externalUrl && (
              <a
                href={stand.externalUrl}
                target="_blank"
                rel="noreferrer nofollow"
                onClick={() => track('external_link')}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 text-[15px] font-bold text-brand-ink"
              >
                <ExternalLink size={16} aria-hidden /> לאתר הספק
              </a>
            )}
          </section>
          {stand.catalogs.length > 0 && (
            <section className={`${CARD} p-5 max-lg:hidden`} aria-label="קטלוגים ומפרטים">
              {catalogs}
            </section>
          )}
        </aside>

        {stand.catalogs.length > 0 && (
          <section className={`${CARD} p-5 lg:hidden`} aria-label="קטלוגים ומפרטים">
            {catalogs}
          </section>
        )}
      </div>

      {/* Phone: the three main actions stay in reach, above the app's own bar */}
      <div className="fixed inset-x-0 bottom-[72px] z-30 flex items-center gap-2 border-t border-hair bg-white/[.98] px-3 py-2.5 shadow-[0_-6px_16px_rgba(30,42,59,.06)] md:hidden">
        <button type="button" onClick={() => setAsk({ kind: 'quote', item: null })} className={`${PRIMARY} min-w-0 flex-1 whitespace-nowrap`}>
          הצעת מחיר
        </button>
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noreferrer" onClick={() => track('whatsapp')} className={`${WHATSAPP} min-w-0 flex-1 whitespace-nowrap`}>
            <MessageCircle size={18} aria-hidden /> וואטסאפ
          </a>
        )}
        <button
          type="button"
          onClick={() => toggleSave(null)}
          aria-pressed={standSaved}
          aria-label={standSaved ? 'הסרת הביתן מהשמורים' : 'שמירת הביתן'}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border-[1.5px] border-hair bg-white text-navy"
        >
          <Bookmark size={20} aria-hidden className={bookmark} />
        </button>
      </div>

      {opened && !ask && (
        <ItemSheet
          item={opened}
          stand={stand}
          saved={saved.has(opened.id)}
          onClose={() => setOpenId(null)}
          onSave={() => toggleSave(opened.id)}
          onAsk={(kind) => setAsk({ kind, item: opened })}
          onVideo={() => track('video_play', opened.id)}
          onQuoteSent={() => track('quote_request', opened.id)}
        />
      )}
      {ask && <AskSheet ask={ask} stand={stand} onClose={() => setAsk(null)} />}

      {notice && (
        <p role="status" className="fixed inset-x-4 bottom-40 z-[60] m-0 mx-auto w-fit max-w-sm rounded-xl bg-navy px-4 py-3 text-center text-[15px] font-semibold text-white shadow-lg md:bottom-8">
          {notice}
        </p>
      )}
    </div>
  )
}
