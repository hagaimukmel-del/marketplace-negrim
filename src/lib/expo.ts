/**
 * The rules of תערוכת הנגרות של Nagarim.B2B (work plan 2026-12-06). Pure
 * functions and constants, no database access, so the API routes, the screens
 * and the tests read the same rules. Client-safe.
 *
 * The limits match the checks in migration 20261207120000_expo_foundations;
 * change both together.
 */

export const EXPO_TITLE = 'תערוכת הנגרות של Nagarim.B2B'

/** The six halls of the map (owner, 2026-12-03), in map order. */
export const EXPO_HALLS = [
  { key: 'boards', name: 'לוחות' },
  { key: 'hardware', name: 'פרזול' },
  { key: 'adhesives', name: 'דבקים וחומרי תחזוקה' },
  { key: 'software', name: 'תוכנות מיחשוב ו-AI' },
  { key: 'design', name: 'אדריכלות ועיצוב פנים' },
  { key: 'machines', name: 'מכונות נגרות' },
] as const

export type HallKey = (typeof EXPO_HALLS)[number]['key']

export function isHallKey(value: unknown): value is HallKey {
  return EXPO_HALLS.some((hall) => hall.key === value)
}

/** Media limits per stand (owner, 2026-12-07). Free during the pilot. */
export const EXPO_LIMITS = {
  videoMaxSeconds: 10,
  imagesPerStand: 50,
  maxFileBytes: 15 * 1024 * 1024,
  whatNewMaxChars: 160,
  offerMaxChars: 160,
} as const

export const EXPO_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const EXPO_VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'] as const

export type MediaCheck = { ok: true } | { ok: false; error: string }

/** Whether one more file may be added to a stand that already holds `imagesSoFar` images. */
export function checkMedia(file: {
  type: string
  bytes: number
  durationSeconds?: number | null
  imagesSoFar: number
}): MediaCheck {
  if (file.bytes <= 0) return { ok: false, error: 'הקובץ ריק' }
  if (file.bytes > EXPO_LIMITS.maxFileBytes) return { ok: false, error: 'הקובץ גדול מ-15MB' }
  if ((EXPO_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    if (file.imagesSoFar >= EXPO_LIMITS.imagesPerStand) {
      return { ok: false, error: `אפשר עד ${EXPO_LIMITS.imagesPerStand} תמונות לביתן` }
    }
    return { ok: true }
  }
  if ((EXPO_VIDEO_TYPES as readonly string[]).includes(file.type)) {
    const seconds = file.durationSeconds
    if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) {
      return { ok: false, error: 'לא הצלחנו לקרוא את אורך הסרטון' }
    }
    // Phones round a 10-second clip up by a few hundredths.
    if (seconds > EXPO_LIMITS.videoMaxSeconds + 0.05) {
      return { ok: false, error: `סרטון עד ${EXPO_LIMITS.videoMaxSeconds} שניות. קצרו ונסו שוב` }
    }
    return { ok: true }
  }
  return { ok: false, error: 'אפשר להעלות תמונה (JPG, PNG, WEBP) או סרטון (MP4, MOV, WEBM)' }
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
