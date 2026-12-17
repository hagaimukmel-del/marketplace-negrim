'use client'

import { useState } from 'react'
import { Bookmark, FileText, Play, Sparkles } from 'lucide-react'
import type { StandView, VisitItem } from '@/lib/expo-visit'

export const PRIMARY = 'inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand px-3 text-[15.5px] font-bold text-navy hover:bg-brand-hover disabled:opacity-60'
export const WHATSAPP = 'inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-ok px-3 text-[15.5px] font-bold text-white hover:brightness-95'
export const PLAIN = 'inline-flex h-12 items-center justify-center gap-2 rounded-xl border-[1.5px] border-hair bg-white px-3 text-[15.5px] font-bold text-navy hover:border-wood'
export const CARD = 'rounded-3xl border border-hair bg-white shadow-[0_2px_14px_rgba(30,42,59,.05)]'

function clock(seconds: number | null): string | null {
  if (seconds == null) return null
  const whole = Math.round(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

export function Catalogs({ catalogs, onOpen }: { catalogs: StandView['catalogs']; onOpen: () => void }) {
  return (
    <>
      <h2 className="m-0 mb-2.5 text-[18px] font-extrabold text-navy">קטלוגים ומפרטים</h2>
      <ul className="m-0 grid list-none gap-2 p-0">
        {catalogs.map((catalog) => (
          <li key={catalog.id}>
            <a
              href={catalog.url}
              target="_blank"
              rel="noreferrer"
              onClick={onOpen}
              className="flex min-h-12 items-center gap-2.5 rounded-xl border border-hair px-3 py-2 text-[15px] font-semibold text-ink hover:border-wood"
            >
              <FileText size={19} className="shrink-0 text-[#B3402E]" aria-hidden />
              <span className="min-w-0 flex-1 break-words">{catalog.title}</span>
              <span className="text-[12px] font-bold text-muted">PDF</span>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}

export function ItemCard({ item, saved, onOpen, onSave }: { item: VisitItem; saved: boolean; onOpen: () => void; onSave: () => void }) {
  const image = item.images[0] ?? null
  const length = clock(item.video?.seconds ?? null)
  return (
    <li className={`${CARD} relative flex flex-col overflow-hidden`}>
      <button type="button" onClick={onOpen} className="flex flex-1 flex-col text-start">
        <span className="relative block w-full bg-wood-soft">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" loading="lazy" decoding="async" className="aspect-[16/10] w-full object-cover" />
          ) : (
            <span className="grid aspect-[16/10] w-full place-items-center text-wood" aria-hidden>
              <Sparkles size={36} />
            </span>
          )}
          {item.video && (
            <span className="tnum absolute bottom-2.5 start-2.5 inline-flex items-center gap-1 rounded-full bg-navy/85 px-2.5 py-1 text-[12.5px] font-bold text-white">
              <Play size={12} className="fill-current" aria-hidden /> סרטון{length ? ` ${length}` : ''}
            </span>
          )}
        </span>
        <span className="flex w-full flex-1 flex-col gap-1.5 p-4">
          <b className="line-clamp-2 break-words text-[17.5px] leading-snug text-navy">{item.title}</b>
          {item.whatNew && (
            <span className="break-words text-[15px] font-semibold leading-snug text-brand-ink">
              <span className="me-1.5 inline-block rounded-md bg-brand-soft px-1.5 text-[12.5px] font-bold ring-1 ring-inset ring-brand-line">מה חדש</span>
              {item.whatNew}
            </span>
          )}
          {item.explainer && <span className="line-clamp-3 break-words text-[15px] leading-relaxed text-muted">{item.explainer}</span>}
          <span className="mt-auto pt-1 text-[15px] font-bold text-navy underline decoration-brand decoration-2 underline-offset-4">לפרטים ולהצעת מחיר</span>
        </span>
      </button>
      <button
        type="button"
        onClick={onSave}
        aria-pressed={saved}
        aria-label={saved ? `הסרת ${item.title} מהשמורים` : `שמירת ${item.title}`}
        className="absolute end-2.5 top-2.5 grid h-11 w-11 place-items-center rounded-full bg-white/95 text-navy shadow"
      >
        <Bookmark size={19} className={saved ? 'fill-brand text-brand' : ''} aria-hidden />
      </button>
    </li>
  )
}

/** Nothing loads until it is pressed, and it never starts by itself. */
export function VideoPlayer({
  video,
  poster,
  title,
  onPlay,
}: {
  video: { url: string; seconds: number | null }
  poster: string | null
  title: string
  onPlay: () => void
}) {
  const [playing, setPlaying] = useState(false)
  const length = clock(video.seconds)
  if (playing) return <video src={video.url} poster={poster ?? undefined} controls autoPlay playsInline className="aspect-video w-full bg-black" />
  return (
    <button
      type="button"
      onClick={() => {
        setPlaying(true)
        onPlay()
      }}
      aria-label={`הפעלת הסרטון: ${title}`}
      className="relative block aspect-video w-full overflow-hidden bg-navy"
    >
      {poster && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover opacity-80" />
      )}
      <span className="absolute inset-0 grid place-items-center">
        <span className="grid h-[68px] w-[68px] place-items-center rounded-full bg-white/95 text-navy shadow-lg">
          <Play size={28} className="fill-current" aria-hidden />
        </span>
      </span>
      {length && <span className="tnum absolute bottom-3 start-3 rounded-md bg-black/70 px-2 py-0.5 text-[13px] font-bold text-white">{length}</span>}
    </button>
  )
}
