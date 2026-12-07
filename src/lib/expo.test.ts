import { describe, expect, it } from 'vitest'
import { checkMedia, cleanExternalUrl, editionPhase, EXPO_HALLS, EXPO_LIMITS, isHallKey, standGaps, standIsReady } from './expo'

describe('exhibition media limits (owner, 2026-12-07)', () => {
  it('takes a video of up to 10 seconds', () => {
    expect(checkMedia({ type: 'video/mp4', bytes: 4_000_000, durationSeconds: 10, imagesSoFar: 0 })).toEqual({ ok: true })
    expect(checkMedia({ type: 'video/quicktime', bytes: 4_000_000, durationSeconds: 10.03, imagesSoFar: 0 })).toEqual({ ok: true })
  })

  it('refuses a longer video, or one whose length could not be read', () => {
    expect(checkMedia({ type: 'video/mp4', bytes: 4_000_000, durationSeconds: 11, imagesSoFar: 0 }).ok).toBe(false)
    expect(checkMedia({ type: 'video/mp4', bytes: 4_000_000, durationSeconds: null, imagesSoFar: 0 }).ok).toBe(false)
    expect(checkMedia({ type: 'video/mp4', bytes: 4_000_000, durationSeconds: Number.NaN, imagesSoFar: 0 }).ok).toBe(false)
  })

  it('stops at 50 images a stand', () => {
    expect(checkMedia({ type: 'image/jpeg', bytes: 200_000, imagesSoFar: 49 })).toEqual({ ok: true })
    expect(checkMedia({ type: 'image/jpeg', bytes: 200_000, imagesSoFar: 50 }).ok).toBe(false)
  })

  it('does not count videos against the image cap', () => {
    expect(checkMedia({ type: 'video/webm', bytes: 1_000, durationSeconds: 5, imagesSoFar: 50 })).toEqual({ ok: true })
  })

  it('refuses empty, oversized and other files', () => {
    expect(checkMedia({ type: 'image/png', bytes: 0, imagesSoFar: 0 }).ok).toBe(false)
    expect(checkMedia({ type: 'image/png', bytes: EXPO_LIMITS.maxFileBytes + 1, imagesSoFar: 0 }).ok).toBe(false)
    expect(checkMedia({ type: 'application/pdf', bytes: 1_000, imagesSoFar: 0 }).ok).toBe(false)
    expect(checkMedia({ type: 'image/svg+xml', bytes: 1_000, imagesSoFar: 0 }).ok).toBe(false)
  })
})

describe('a stand appears on the map only when ready (decision 3, 2026-12-06)', () => {
  const ready = { hasLogo: true, about: 'יבואן פרזול', itemCount: 1 }

  it('needs a logo, an about text and one item', () => {
    expect(standGaps(ready)).toEqual([])
    expect(standIsReady(ready)).toBe(true)
    expect(standGaps({ hasLogo: false, about: '  ', itemCount: 0 })).toEqual(['logo', 'about', 'item'])
  })

  it('never shows a stand that opted out of the edition', () => {
    expect(standIsReady({ ...ready, opted_out: true })).toBe(false)
  })
})

describe('the supplier link on a stand', () => {
  it('keeps https links only', () => {
    expect(cleanExternalUrl(' https://example.co.il/catalog ')).toBe('https://example.co.il/catalog')
    expect(cleanExternalUrl('http://example.co.il')).toBeNull()
    expect(cleanExternalUrl('javascript:alert(1)')).toBeNull()
    expect(cleanExternalUrl('https://localhost')).toBeNull()
    expect(cleanExternalUrl('')).toBeNull()
    expect(cleanExternalUrl(42)).toBeNull()
  })
})

describe('edition phase', () => {
  const edition = { opensAt: '2027-01-26T05:00:00Z', closesAt: '2027-01-28T20:00:00Z' }
  it('is open only between the opening and the closing', () => {
    expect(editionPhase(edition, new Date('2027-01-26T04:59:59Z'))).toBe('before')
    expect(editionPhase(edition, new Date('2027-01-26T05:00:00Z'))).toBe('open')
    expect(editionPhase(edition, new Date('2027-01-28T19:59:59Z'))).toBe('open')
    expect(editionPhase(edition, new Date('2027-01-28T20:00:00Z'))).toBe('after')
  })
})

describe('halls', () => {
  it('are the six the owner named', () => {
    expect(EXPO_HALLS.map((hall) => hall.key)).toEqual(['boards', 'hardware', 'adhesives', 'software', 'design', 'machines'])
    expect(isHallKey('hardware')).toBe(true)
    expect(isHallKey('kitchens')).toBe(false)
  })
})
