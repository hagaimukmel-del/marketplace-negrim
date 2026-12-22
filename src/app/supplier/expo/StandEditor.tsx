'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Eye, FileText, ImagePlus, Star, Trash2, Video } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { downscaleImage } from '@/lib/image-downscale'
import { boothLabel, checkMedia, EXPO_FREE_LABEL, EXPO_LIMITS, EXPO_TITLE, type ReadinessGap } from '@/lib/expo'
import type { StandItem, StandMedia, SupplierStand } from '@/lib/expo-stand'

export interface CatalogOption {
  id: string
  name: string
  imageUrl: string | null
}

const GAP_TEXT: Record<ReadinessGap, { label: string; href?: string }> = {
  logo: { label: 'להעלות לוגו', href: '/supplier?tab=business' },
  about: { label: 'לכתוב "מי אנחנו"', href: '/supplier?tab=business' },
  item: { label: 'להוסיף לפחות פריט אחד ל"חדש לתערוכה"' },
}

function dateHe(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', timeZone: 'Asia/Jerusalem' })
}

async function send(url: string, method: string, body?: unknown): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'השמירה נכשלה')
  return data
}

/** The length of a video file in seconds, read in the browser before anything is uploaded. */
function videoSeconds(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url)
      resolve(Number.isFinite(video.duration) ? video.duration : null)
    }
    video.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(null)
    }
    video.src = url
  })
}

/**
 * The supplier's stand editor. Every change saves at once and the page
 * reloads its data, so what the supplier sees is what is stored.
 */
export default function StandEditor({
  stand,
  catalog,
  hasLogo,
  hasAbout,
  company,
}: {
  stand: SupplierStand
  catalog: CatalogOption[]
  hasLogo: boolean
  hasAbout: boolean
  company: string
}) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [tagline, setTagline] = useState(stand.tagline ?? '')
  const [offer, setOffer] = useState(stand.offerText ?? '')
  const [link, setLink] = useState(stand.externalUrl ?? '')
  const [pick, setPick] = useState('')
  const [freeTitle, setFreeTitle] = useState('')
  const galleryInput = useRef<HTMLInputElement>(null)
  const catalogInput = useRef<HTMLInputElement>(null)

  const run = async (key: string, work: () => Promise<unknown>, done?: string) => {
    setBusy(key)
    setMessage(null)
    try {
      await work()
      if (done) setMessage({ kind: 'ok', text: done })
      router.refresh()
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'משהו השתבש' })
    } finally {
      setBusy(null)
    }
  }

  const upload = async (file: File, itemId: string | null, imagesSoFar: number) => {
    const isVideo = file.type.startsWith('video/')
    const isPdf = file.type === 'application/pdf'
    const ready = isVideo || isPdf ? file : await downscaleImage(file)
    const durationSeconds = isVideo ? await videoSeconds(file) : null
    const check = checkMedia({ type: ready.type, bytes: ready.size, durationSeconds, imagesSoFar, catalogsSoFar: stand.catalogCount })
    if (!check.ok) throw new Error(check.error)
    const meta = {
      type: ready.type,
      bytes: ready.size,
      duration_seconds: durationSeconds,
      item_id: itemId,
      file_name: file.name,
    }
    const signed = await send('/api/supplier/expo/media', 'POST', { action: 'sign', ...meta })
    const path = signed.path as string
    const { error } = await supabase.storage.from('expo-media').uploadToSignedUrl(path, signed.token as string, ready, {
      contentType: ready.type,
    })
    if (error) throw new Error('ההעלאה נכשלה. נסו שוב')
    await send('/api/supplier/expo/media', 'POST', { action: 'commit', path, ...meta })
  }

  const uploadMany = (files: FileList | null, itemId: string | null, key?: string) => {
    if (!files?.length) return
    const list = Array.from(files)
    void run(
      key ?? (itemId ? `media-${itemId}` : 'gallery'),
      async () => {
        let count = stand.imageCount
        for (const file of list) {
          await upload(file, itemId, count)
          if (file.type.startsWith('image/')) count += 1
        }
      },
      list.length > 1 ? `${list.length} קבצים הועלו` : 'הקובץ הועלה',
    )
  }

  const inCatalog = new Set(stand.items.map((item) => item.productId).filter(Boolean))
  const choices = catalog.filter((option) => !inCatalog.has(option.id))
  const ready = !stand.optedOut && stand.gaps.length === 0
  const booth = boothLabel(stand.hallNo, stand.boothNo)

  return (
    <div className="space-y-4" dir="rtl">
      <header className="rounded-2xl bg-[#1E2A3B] p-5 text-white">
        <p className="text-sm font-bold text-amber-300">מהדורה {stand.edition.number}{stand.edition.theme ? ` · ${stand.edition.theme}` : ''}</p>
        <h1 className="mt-1 text-2xl font-bold">{EXPO_TITLE}</h1>
        <p className="mt-1 text-slate-300">
          {dateHe(stand.edition.opensAt)} עד {dateHe(stand.edition.closesAt)}
          {stand.edition.standContentDeadline && ` · מועד אחרון לתוכן בביתן: ${dateHe(stand.edition.standContentDeadline)}`}
        </p>
        <p className="mt-3 text-sm text-slate-300">ביתן של {company}. בתערוכה אין מחירים. ההשתתפות {EXPO_FREE_LABEL}.</p>
      </header>

      <section className={`rounded-2xl border p-4 ${ready ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
        {stand.optedOut ? (
          <p className="font-bold text-stone-800">סימנתם שאתם לא משתתפים במהדורה הזו. הביתן לא יופיע במפה.</p>
        ) : ready ? (
          <p className="flex items-center gap-2 font-bold text-emerald-800">
            <Check size={18} /> הביתן מוכן ויופיע במפה כשהתערוכה תיפתח.{booth ? ` המקום שלכם: ${booth}.` : ''}
          </p>
        ) : (
          <>
            <p className="font-bold text-stone-800">כדי שהביתן יופיע במפה, חסר:</p>
            <ul className="mt-2 grid gap-1 text-stone-700">
              {stand.gaps.map((gap) => (
                <li key={gap}>
                  · {GAP_TEXT[gap].href ? <Link className="font-bold underline" href={GAP_TEXT[gap].href}>{GAP_TEXT[gap].label}</Link> : GAP_TEXT[gap].label}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {stand.id && (
        <Link href={`/app/expo/stands/${stand.id}`} target="_blank" className="inline-flex h-11 items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 font-bold text-stone-800">
          <Eye size={18} /> כך הביתן ייראה לנגריות
        </Link>
      )}

      <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
        <h2 className="text-lg font-bold text-stone-900">השלט של הביתן</h2>
        {!hasLogo || !hasAbout ? (
          <p className="text-sm text-stone-600">השלט לוקח את הלוגו ואת &quot;מי אנחנו&quot; מפרטי העסק שלכם.</p>
        ) : null}
        <label className="block">
          <span className="text-sm font-bold text-stone-600">משפט קצר מתחת לשם (עד {EXPO_LIMITS.taglineMaxChars} תווים), לא חובה</span>
          <input
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            maxLength={EXPO_LIMITS.taglineMaxChars}
            placeholder="למשל: פרזול חכם למטבחים ולארונות"
            className="mt-1 h-11 w-full rounded-xl border border-stone-300 px-3"
          />
        </label>
        <label className="block">
          <span className="text-sm font-bold text-stone-600">הצעת התערוכה, בלי מחיר (עד {EXPO_LIMITS.offerMaxChars} תווים)</span>
          <input
            value={offer}
            onChange={(e) => setOffer(e.target.value)}
            maxLength={EXPO_LIMITS.offerMaxChars}
            placeholder="למשל: דוגמית חינם לכל נגרייה שמבקשת הצעה"
            className="mt-1 h-11 w-full rounded-xl border border-stone-300 px-3"
          />
        </label>
        <label className="block">
          <span className="text-sm font-bold text-stone-600">קישור שלכם (אתר, קטלוג), לא חובה</span>
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            dir="ltr"
            placeholder="https://"
            className="mt-1 h-11 w-full rounded-xl border border-stone-300 px-3 text-left"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => run('stand', () => send('/api/supplier/expo/stand', 'PATCH', { tagline, offer_text: offer, external_url: link }), 'נשמר')}
            className="h-11 rounded-xl bg-[#1E2A3B] px-5 font-bold text-white disabled:opacity-60"
          >
            שמירה
          </button>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={stand.optedOut}
              disabled={busy !== null}
              onChange={(e) => run('optout', () => send('/api/supplier/expo/stand', 'PATCH', { opted_out: e.target.checked }))}
            />
            לא משתתפים במהדורה הזו
          </label>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
        <h2 className="text-lg font-bold text-stone-900">חדש לתערוכה</h2>
        <p className="text-sm text-stone-600">
          מה שתרצו שנגריות יראו ראשון. מוצר ותיק יכול להיות חדש למי שלא מכיר אותו. לכל פריט: שורה של &quot;מה חדש&quot;, הסבר קצר, ותמונות או סרטון עד {EXPO_LIMITS.videoMaxSeconds} שניות.
        </p>

        <div className="flex flex-wrap gap-2">
          {choices.length > 0 && (
            <>
              <select value={pick} onChange={(e) => setPick(e.target.value)} className="h-11 min-w-0 flex-1 rounded-xl border border-stone-300 px-3">
                <option value="">בחרו מוצר מהקטלוג שלכם</option>
                {choices.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!pick || busy !== null}
                onClick={() => run('add', async () => {
                  await send('/api/supplier/expo/items', 'POST', { product_id: pick })
                  setPick('')
                }, 'הפריט נוסף')}
                className="h-11 rounded-xl bg-amber-500 px-4 font-bold text-stone-900 disabled:opacity-50"
              >
                הוספה
              </button>
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            value={freeTitle}
            onChange={(e) => setFreeTitle(e.target.value)}
            maxLength={120}
            placeholder="או פריט שלא בקטלוג (שירות, תוכנה, פרויקט)"
            className="h-11 min-w-0 flex-1 rounded-xl border border-stone-300 px-3"
          />
          <button
            type="button"
            disabled={!freeTitle.trim() || busy !== null}
            onClick={() => run('add-free', async () => {
              await send('/api/supplier/expo/items', 'POST', { title_he: freeTitle })
              setFreeTitle('')
            }, 'הפריט נוסף')}
            className="h-11 rounded-xl border border-stone-300 px-4 font-bold text-stone-800 disabled:opacity-50"
          >
            הוספה
          </button>
        </div>

        {stand.items.length === 0 ? (
          <p className="rounded-xl bg-stone-50 p-4 text-center text-stone-600">עוד אין פריטים. פריט אחד מספיק כדי שהביתן יופיע.</p>
        ) : (
          <ul className="grid gap-3">
            {stand.items.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                media={stand.media.filter((m) => m.itemId === item.id)}
                busy={busy}
                onSave={(fields) => run(`item-${item.id}`, () => send('/api/supplier/expo/items', 'PATCH', { id: item.id, ...fields }), 'נשמר')}
                onDelete={() => {
                  if (!window.confirm(`להוריד את "${item.title}" מהביתן?`)) return
                  void run(`del-${item.id}`, () => send(`/api/supplier/expo/items?id=${item.id}`, 'DELETE'))
                }}
                onFiles={(files) => uploadMany(files, item.id)}
                onDeleteMedia={(id) => run(`media-del-${id}`, () => send(`/api/supplier/expo/media?id=${id}`, 'DELETE'))}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
        <div className="flex items-center gap-3">
          <h2 className="flex-1 text-lg font-bold text-stone-900">גלריית הביתן</h2>
          <span className="tnum text-sm font-bold text-stone-600">
            {stand.imageCount} מתוך {EXPO_LIMITS.imagesPerStand} תמונות
          </span>
        </div>
        <input
          ref={galleryInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            uploadMany(e.target.files, null)
            e.target.value = ''
          }}
        />
        <button
          type="button"
          disabled={busy !== null || stand.imageCount >= EXPO_LIMITS.imagesPerStand}
          onClick={() => galleryInput.current?.click()}
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-stone-300 px-4 font-bold text-stone-800 disabled:opacity-50"
        >
          <ImagePlus size={18} /> {busy === 'gallery' ? 'מעלה...' : 'הוספת תמונות'}
        </button>
        <p className="text-sm text-stone-600">הכוכב בוחר את התמונה הראשית, זו שבראש הביתן.</p>
        <MediaGrid
          media={stand.media.filter((m) => m.itemId === null && m.kind === 'image')}
          busy={busy}
          heroId={stand.heroMediaId}
          onHero={(id) => run('hero', () => send('/api/supplier/expo/stand', 'PATCH', { hero_media_id: id }), 'התמונה הראשית נשמרה')}
          onDelete={(id) => run(`media-del-${id}`, () => send(`/api/supplier/expo/media?id=${id}`, 'DELETE'))}
        />
      </section>

      <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
        <div className="flex items-center gap-3">
          <h2 className="flex-1 text-lg font-bold text-stone-900">קטלוגים להורדה</h2>
          <span className="tnum text-sm font-bold text-stone-600">
            {stand.catalogCount} מתוך {EXPO_LIMITS.catalogsPerStand}
          </span>
        </div>
        <p className="text-sm text-stone-600">קובצי PDF עד {EXPO_LIMITS.largeFileMaxBytes / 1024 / 1024}MB. נגריות יוכלו לפתוח ולהוריד אותם מהביתן.</p>
        <input
          ref={catalogInput}
          type="file"
          accept="application/pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            uploadMany(e.target.files, null, 'catalog')
            e.target.value = ''
          }}
        />
        <button
          type="button"
          disabled={busy !== null || stand.catalogCount >= EXPO_LIMITS.catalogsPerStand}
          onClick={() => catalogInput.current?.click()}
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-stone-300 px-4 font-bold text-stone-800 disabled:opacity-50"
        >
          <FileText size={18} /> {busy === 'catalog' ? 'מעלה...' : 'הוספת קטלוג'}
        </button>
        {stand.catalogCount > 0 && (
          <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
            {stand.media
              .filter((m) => m.kind === 'catalog')
              .map((m, index) => (
                <li key={m.id} className="flex items-center gap-3 px-3 py-2">
                  <FileText size={18} className="shrink-0 text-red-700" />
                  <a href={m.url} target="_blank" rel="noreferrer" className="shrink-0 text-sm font-bold text-stone-700 underline">
                  פתיחה
                </a>
                <input
                  defaultValue={m.title ?? `קטלוג ${index + 1}`}
                  maxLength={EXPO_LIMITS.catalogTitleMaxChars}
                  aria-label="שם הקטלוג"
                  disabled={busy !== null}
                  onBlur={(e) => {
                    const title = e.target.value.trim()
                    if (title && title !== (m.title ?? `קטלוג ${index + 1}`)) void run(`title-${m.id}`, () => send('/api/supplier/expo/media', 'PATCH', { id: m.id, title }), 'השם נשמר')
                  }}
                  className="h-9 min-w-0 flex-1 rounded-lg border border-stone-200 px-2 font-semibold text-stone-800"
                />
                  <button
                    type="button"
                    aria-label="מחיקת הקטלוג"
                    disabled={busy !== null}
                    onClick={() => run(`media-del-${m.id}`, () => send(`/api/supplier/expo/media?id=${m.id}`, 'DELETE'))}
                    className="grid h-9 w-9 place-items-center rounded-lg text-stone-500 hover:bg-stone-100"
                  >
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
          </ul>
        )}
      </section>

      {message && (
        <p role="status" className={`sticky bottom-3 rounded-xl px-4 py-3 font-bold shadow ${message.kind === 'ok' ? 'bg-emerald-700 text-white' : 'bg-red-700 text-white'}`}>
          {message.text}
        </p>
      )}
    </div>
  )
}

function ItemCard({
  item,
  media,
  busy,
  onSave,
  onDelete,
  onFiles,
  onDeleteMedia,
}: {
  item: StandItem
  media: StandMedia[]
  busy: string | null
  onSave: (fields: { what_new: string; explainer: string }) => void
  onDelete: () => void
  onFiles: (files: FileList | null) => void
  onDeleteMedia: (id: string) => void
}) {
  const [whatNew, setWhatNew] = useState(item.whatNew ?? '')
  const [explainer, setExplainer] = useState(item.explainer ?? '')
  const input = useRef<HTMLInputElement>(null)
  const hasVideo = media.some((m) => m.kind === 'video')

  return (
    <li className="rounded-xl border border-stone-200 p-3">
      <div className="flex items-center gap-3">
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt="" className="h-12 w-12 rounded-lg border border-stone-200 object-cover" />
        ) : null}
        <b className="min-w-0 flex-1 text-stone-900">{item.title}</b>
        <button type="button" onClick={onDelete} disabled={busy !== null} aria-label="להוריד מהביתן" className="grid h-9 w-9 place-items-center rounded-lg text-stone-500 hover:bg-stone-100">
          <Trash2 size={17} />
        </button>
      </div>
      <label className="mt-2 block">
        <span className="text-sm font-bold text-stone-600">מה חדש, בשורה אחת</span>
        <input value={whatNew} onChange={(e) => setWhatNew(e.target.value)} maxLength={EXPO_LIMITS.whatNewMaxChars} className="mt-1 h-10 w-full rounded-lg border border-stone-300 px-3" />
      </label>
      <label className="mt-2 block">
        <span className="text-sm font-bold text-stone-600">הסבר קצר (למי שלא רואה סרטון)</span>
        <textarea value={explainer} onChange={(e) => setExplainer(e.target.value)} maxLength={1200} rows={3} className="mt-1 w-full rounded-lg border border-stone-300 p-2" />
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => onSave({ what_new: whatNew, explainer })}
          className="h-10 rounded-lg bg-[#1E2A3B] px-4 font-bold text-white disabled:opacity-60"
        >
          שמירה
        </button>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
          multiple
          className="hidden"
          onChange={(e) => {
            onFiles(e.target.files)
            e.target.value = ''
          }}
        />
        <button type="button" disabled={busy !== null} onClick={() => input.current?.click()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-stone-300 px-3 text-sm font-bold text-stone-800">
          <Video size={16} /> {busy === `media-${item.id}` ? 'מעלה...' : hasVideo ? 'תמונות או סרטון חדש' : `תמונות או סרטון (עד ${EXPO_LIMITS.videoMaxSeconds} שניות)`}
        </button>
      </div>
      <MediaGrid media={media} busy={busy} onDelete={onDeleteMedia} />
    </li>
  )
}

function MediaGrid({
  media,
  busy,
  onDelete,
  heroId,
  onHero,
}: {
  media: StandMedia[]
  busy: string | null
  onDelete: (id: string) => void
  /** With onHero: the gallery image chosen for the top of the stand. */
  heroId?: string | null
  onHero?: (id: string) => void
}) {
  if (!media.length) return null
  return (
    <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
      {media.map((m) => (
        <li key={m.id} className="relative overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
          {m.kind === 'video' ? (
            <video src={m.url} muted playsInline className="aspect-square w-full object-cover" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.url} alt="" className="aspect-square w-full object-cover" />
          )}
          {m.kind === 'video' && <span className="absolute start-1 top-1 rounded bg-black/70 px-1.5 text-xs font-bold text-white">{m.durationSeconds?.toFixed(0)} שנ׳</span>}
          {onHero && (
            <button
              type="button"
              aria-label="תמונה ראשית"
              aria-pressed={heroId === m.id}
              disabled={busy !== null}
              onClick={() => onHero(m.id)}
              className={`absolute start-1 top-1 grid h-7 w-7 place-items-center rounded-full ${heroId === m.id ? 'bg-amber-400 text-stone-900' : 'bg-white/90 text-stone-700'}`}
            >
              <Star size={14} className={heroId === m.id ? 'fill-current' : ''} />
            </button>
          )}
          <button
            type="button"
            aria-label="מחיקה"
            disabled={busy !== null}
            onClick={() => onDelete(m.id)}
            className="absolute end-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-stone-700"
          >
            <Trash2 size={14} />
          </button>
        </li>
      ))}
    </ul>
  )
}
