'use client'

import { NO_UTM, cleanUtm, hasUtm, type Answer, type Audience, type ClientEvent, type SurveyPage, type Utm } from '@/lib/expo-survey'

/**
 * The browser side of the exhibition demand check: an anonymous visitor id,
 * the first UTM source, and sending events. The id is a random UUID in this
 * browser's storage, nothing more: no fingerprinting, so a cleared browser or
 * a second device counts as a new visitor, and the counts are estimates.
 */

const VISITOR_KEY = 'nb_expo_vid'
const UTM_KEY = 'nb_expo_utm'
const ANSWER_KEY = 'nb_expo_answer_'

let memoryId: string | null = null

function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // Older browsers: a v4 UUID from getRandomValues.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function visitorId(): string {
  try {
    const stored = localStorage.getItem(VISITOR_KEY)
    if (stored) return stored
    const id = newId()
    localStorage.setItem(VISITOR_KEY, id)
    return id
  } catch {
    // Storage blocked (private mode): one id for this page view.
    memoryId ??= newId()
    return memoryId
  }
}

/** The first source this browser arrived with; a later visit with UTM does not replace it. */
export function rememberUtm(fromUrl: Utm): Utm {
  try {
    const stored = localStorage.getItem(UTM_KEY)
    if (stored) {
      const parsed = cleanUtm(JSON.parse(stored))
      if (hasUtm(parsed)) return parsed
    }
    if (hasUtm(fromUrl)) localStorage.setItem(UTM_KEY, JSON.stringify(fromUrl))
  } catch {
    // ignore
  }
  return hasUtm(fromUrl) ? fromUrl : NO_UTM
}

export function storedAnswer(audience: Audience): Answer | null {
  try {
    const value = localStorage.getItem(ANSWER_KEY + audience)
    return value === 'yes' || value === 'maybe' || value === 'no' ? value : null
  } catch {
    return null
  }
}

export function storeAnswer(audience: Audience, answer: Answer): void {
  try {
    localStorage.setItem(ANSWER_KEY + audience, answer)
  } catch {
    // ignore
  }
}

export function track(
  event: ClientEvent,
  data: { audience?: Audience | null; page?: SurveyPage; answer?: Answer | null; detail?: string; utm: Utm }
): void {
  const body = JSON.stringify({ visitorId: visitorId(), event, ...data })
  try {
    // keepalive lets a click on a link still send its event as the page leaves.
    void fetch('/api/expo/event', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {})
  } catch {
    // Measurement never breaks the page.
  }
}
