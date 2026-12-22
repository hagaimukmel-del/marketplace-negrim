/**
 * The rules of תערוכת הנגרות של Nagarim.B2B (work plan 2026-12-06). Pure
 * functions and constants, no database access, so the API routes, the screens
 * and the tests read the same rules. Client-safe.
 *
 * The limits match the checks in migration 20261207120000_expo_foundations;
 * change both together.
 */

export const EXPO_TITLE = 'תערוכת הנגרות של Nagarim.B2B'

/** What exhibitors pay: nothing in the first edition (owner, 2026-12-22). Quoted by the terms, the sign-up and the survey mails. */
export const EXPO_FREE_LABEL = 'חינם במהדורה הראשונה של התערוכה'

/**
 * Halls are numbered, not by product category (owner, 2026-12-09): a company
 * has one booth and shows there whatever it wants. expo_assign_booth() in the
 * database hands out the places, in the order stands become ready; its default
 * is the same number, change both together.
 */
export const EXPO_BOOTHS_PER_HALL = 12

/** "אולם 2 · ביתן 7", or null before the stand has its place. */
export function boothLabel(hallNo: number | null, boothNo: number | null): string | null {
  return hallNo && boothNo ? `אולם ${hallNo} · ביתן ${boothNo}` : null
}

/** What a signed-in carpentry's browser may report from a stand. The server adds who and which stand. */
export const EXPO_CLIENT_EVENTS = ['item_view', 'video_play', 'catalog_view', 'whatsapp', 'call', 'external_link', 'quote_request'] as const
export type ExpoClientEvent = (typeof EXPO_CLIENT_EVENTS)[number]

export function isExpoClientEvent(value: unknown): value is ExpoClientEvent {
  return (EXPO_CLIENT_EVENTS as readonly unknown[]).includes(value)
}

/**
 * Media limits per stand. Free during the pilot. Owner, 2026-12-07; videos up
 * to 60 seconds and PDF catalogues approved 2026-12-09; 10 catalogues a stand, 2026-12-13.
 */
export const EXPO_LIMITS = {
  videoMaxSeconds: 60,
  imagesPerStand: 50,
  catalogsPerStand: 10,
  imageMaxBytes: 15 * 1024 * 1024,
  /** Videos and catalogues; also the expo-media bucket's per-file limit. */
  largeFileMaxBytes: 50 * 1024 * 1024,
  whatNewMaxChars: 160,
  offerMaxChars: 160,
  taglineMaxChars: 90,
  catalogTitleMaxChars: 120,
} as const

/**
 * A stand's images, videos and catalogues are kept this many months after its
 * edition closes, then deleted (owner, 2026-12-17). The supplier is mailed
 * EXPO_PURGE_WARN_DAYS before. The terms quote both numbers from here.
 */
export const EXPO_MEDIA_RETENTION_MONTHS = 6
export const EXPO_PURGE_WARN_DAYS = 7

/** When a closed edition's stand files are deleted. */
export function mediaPurgeDate(closesAt: string | Date): Date {
  const date = new Date(closesAt)
  date.setUTCMonth(date.getUTCMonth() + EXPO_MEDIA_RETENTION_MONTHS)
  return date
}

/**
 * What the daily run does with one closed edition's stands now: warn the
 * suppliers a week before the files go, delete them once the time has come,
 * or nothing yet. A warning that never went out (the run was down that week)
 * does not hold the deletion back past its date by more than the warning
 * period: the stand is warned, and deleted on the next run after that.
 */
export function purgeStep(
  closesAt: string,
  stand: { purgeWarnedAt: string | null; mediaPurgedAt: string | null },
  now: Date = new Date()
): 'none' | 'warn' | 'purge' {
  if (stand.mediaPurgedAt) return 'none'
  const purgeAt = mediaPurgeDate(closesAt)
  const warnAt = new Date(purgeAt.getTime() - EXPO_PURGE_WARN_DAYS * 24 * 60 * 60 * 1000)
  if (now < warnAt) return 'none'
  if (!stand.purgeWarnedAt) return 'warn'
  const warnedLongEnough = now.getTime() - new Date(stand.purgeWarnedAt).getTime() >= EXPO_PURGE_WARN_DAYS * 24 * 60 * 60 * 1000
  return now >= purgeAt && warnedLongEnough ? 'purge' : 'none'
}

export const EXPO_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const EXPO_VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'] as const
export const EXPO_CATALOG_TYPES = ['application/pdf'] as const

export type MediaKind = 'image' | 'video' | 'catalog'
export type MediaCheck = { ok: true; kind: MediaKind } | { ok: false; error: string }

const MB = 1024 * 1024

/**
 * Whether one more file may be added to a stand that already holds
 * `imagesSoFar` images and `catalogsSoFar` catalogues.
 */
export function checkMedia(file: {
  type: string
  bytes: number
  durationSeconds?: number | null
  imagesSoFar: number
  catalogsSoFar?: number
}): MediaCheck {
  if (file.bytes <= 0) return { ok: false, error: 'הקובץ ריק' }
  if ((EXPO_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    if (file.bytes > EXPO_LIMITS.imageMaxBytes) {
      return { ok: false, error: `תמונה עד ${EXPO_LIMITS.imageMaxBytes / MB}MB` }
    }
    if (file.imagesSoFar >= EXPO_LIMITS.imagesPerStand) {
      return { ok: false, error: `אפשר עד ${EXPO_LIMITS.imagesPerStand} תמונות לביתן` }
    }
    return { ok: true, kind: 'image' }
  }
  if ((EXPO_VIDEO_TYPES as readonly string[]).includes(file.type)) {
    if (file.bytes > EXPO_LIMITS.largeFileMaxBytes) {
      return { ok: false, error: `סרטון עד ${EXPO_LIMITS.largeFileMaxBytes / MB}MB` }
    }
    const seconds = file.durationSeconds
    if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) {
      return { ok: false, error: 'לא הצלחנו לקרוא את אורך הסרטון' }
    }
    // Phones round a 60-second clip up by a few hundredths.
    if (seconds > EXPO_LIMITS.videoMaxSeconds + 0.05) {
      return { ok: false, error: `סרטון עד ${EXPO_LIMITS.videoMaxSeconds} שניות. קצרו ונסו שוב` }
    }
    return { ok: true, kind: 'video' }
  }
  if ((EXPO_CATALOG_TYPES as readonly string[]).includes(file.type)) {
    if (file.bytes > EXPO_LIMITS.largeFileMaxBytes) {
      return { ok: false, error: `קטלוג עד ${EXPO_LIMITS.largeFileMaxBytes / MB}MB` }
    }
    if ((file.catalogsSoFar ?? 0) >= EXPO_LIMITS.catalogsPerStand) {
      return { ok: false, error: `אפשר עד ${EXPO_LIMITS.catalogsPerStand} קטלוגים לביתן` }
    }
    return { ok: true, kind: 'catalog' }
  }
  return { ok: false, error: 'אפשר להעלות תמונה (JPG, PNG, WEBP), סרטון (MP4, MOV, WEBM) או קטלוג (PDF)' }
}

/** A catalogue's name on the stand, from the name of the uploaded file. */
export function catalogTitle(fileName: string): string | null {
  const title = fileName.replace(/\.pdf$/i, '').replace(/[_\s]+/g, ' ').trim()
  return title ? title.slice(0, EXPO_LIMITS.catalogTitleMaxChars) : null
}

export interface StandFacts {
  hasLogo: boolean
  about: string | null
  itemCount: number
  opted_out?: boolean
}

export type ReadinessGap = 'logo' | 'about' | 'item'

/**
 * What a stand still lacks before it may appear on the map (decision 3,
 * approved 2026-12-06): a logo, "מי אנחנו", and at least one item.
 */
export function standGaps(stand: StandFacts): ReadinessGap[] {
  const gaps: ReadinessGap[] = []
  if (!stand.hasLogo) gaps.push('logo')
  if (!stand.about || !stand.about.trim()) gaps.push('about')
  if (stand.itemCount < 1) gaps.push('item')
  return gaps
}

export function standIsReady(stand: StandFacts): boolean {
  return !stand.opted_out && standGaps(stand).length === 0
}

/** A supplier's own link on a stand: https only, so a stand cannot carry a script or a plain-http page. */
export function cleanExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const value = raw.trim()
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || !url.hostname.includes('.')) return null
    return url.toString()
  } catch {
    return null
  }
}

export type EditionPhase = 'before' | 'open' | 'after'

/** Where an edition stands at `now`. The door opens only while 'open'. */
export function editionPhase(edition: { opensAt: string; closesAt: string }, now: Date = new Date()): EditionPhase {
  const t = now.getTime()
  if (t < Date.parse(edition.opensAt)) return 'before'
  if (t >= Date.parse(edition.closesAt)) return 'after'
  return 'open'
}

/** An Israeli wall-clock date and time ("2027-01-26", "09:00") as an instant. Follows summer time. */
export function israelInstant(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null
  const probe = new Date(`${date}T12:00:00Z`)
  if (Number.isNaN(probe.getTime())) return null
  const offset =
    new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', timeZoneName: 'longOffset' })
      .formatToParts(probe)
      .find((part) => part.type === 'timeZoneName')
      ?.value.replace('GMT', '') || '+02:00'
  const instant = new Date(`${date}T${time}:00${offset}`)
  return Number.isNaN(instant.getTime()) ? null : instant
}

/** The same instant back as Israeli date and time, for the admin form. */
export function israelParts(iso: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` }
}

export interface EditionInput {
  number: number
  theme: string | null
  opens_at: string
  closes_at: string
  supplier_signup_deadline: string | null
  stand_content_deadline: string | null
}

/** The operator's edition form, checked. Times are Israeli wall-clock. */
export function parseEditionInput(body: Record<string, unknown>): { ok: true; value: EditionInput } | { ok: false; error: string } {
  const number = Number(body.number)
  if (!Number.isInteger(number) || number < 1) return { ok: false, error: 'מספר מהדורה לא תקין' }
  const str = (key: string) => (typeof body[key] === 'string' ? (body[key] as string).trim() : '')
  const opens = israelInstant(str('opens_date'), str('opens_time') || '09:00')
  const closes = israelInstant(str('closes_date'), str('closes_time') || '21:00')
  if (!opens || !closes) return { ok: false, error: 'חסרים תאריכי פתיחה וסגירה' }
  if (closes <= opens) return { ok: false, error: 'הסגירה חייבת להיות אחרי הפתיחה' }
  const day = (key: string): string | null | 'invalid' => {
    const value = str(key)
    if (!value) return null
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : 'invalid'
  }
  const signup = day('supplier_signup_deadline')
  const content = day('stand_content_deadline')
  if (signup === 'invalid' || content === 'invalid') return { ok: false, error: 'תאריך יעד לא תקין' }
  const theme = str('theme').slice(0, 120) || null
  return {
    ok: true,
    value: { number, theme, opens_at: opens.toISOString(), closes_at: closes.toISOString(), supplier_signup_deadline: signup, stand_content_deadline: content },
  }
}
