import { describe, expect, it } from 'vitest'
import { boothLabel, catalogTitle, checkMedia, cleanExternalUrl, editionPhase, EXPO_LIMITS, EXPO_MEDIA_RETENTION_MONTHS, EXPO_PURGE_WARN_DAYS, mediaPurgeDate, purgeStep, isExpoClientEvent, israelInstant, israelParts, parseEditionInput, standGaps, standIsReady } from './expo'

describe('exhibition media limits (owner, 2026-12-07; 60s and catalogues 2026-12-09)', () => {
  it('takes a video of up to 60 seconds', () => {
    expect(checkMedia({ type: 'video/mp4', bytes: 4_000_000, durationSeconds: 10, imagesSoFar: 0 })).toEqual({ ok: true, kind: 'video' })
    expect(checkMedia({ type: 'video/mp4', bytes: 40_000_000, durationSeconds: 60, imagesSoFar: 0 })).toEqual({ ok: true, kind: 'video' })
    expect(checkMedia({ type: 'video/quicktime', bytes: 4_000_000, durationSeconds: 60.03, imagesSoFar: 0 })).toEqual({ ok: true, kind: 'video' })
  })

  it('refuses a longer or larger video, or one whose length could not be read', () => {
    expect(checkMedia({ type: 'video/mp4', bytes: 4_000_000, durationSeconds: 61, imagesSoFar: 0 }).ok).toBe(false)
    expect(checkMedia({ type: 'video/mp4', bytes: EXPO_LIMITS.largeFileMaxBytes + 1, durationSeconds: 30, imagesSoFar: 0 }).ok).toBe(false)
    expect(checkMedia({ type: 'video/mp4', bytes: 4_000_000, durationSeconds: null, imagesSoFar: 0 }).ok).toBe(false)
    expect(checkMedia({ type: 'video/mp4', bytes: 4_000_000, durationSeconds: Number.NaN, imagesSoFar: 0 }).ok).toBe(false)
  })

  it('stops at 50 images a stand, 15MB each', () => {
    expect(checkMedia({ type: 'image/jpeg', bytes: 200_000, imagesSoFar: 49 })).toEqual({ ok: true, kind: 'image' })
    expect(checkMedia({ type: 'image/jpeg', bytes: 200_000, imagesSoFar: 50 }).ok).toBe(false)
    expect(checkMedia({ type: 'image/png', bytes: EXPO_LIMITS.imageMaxBytes + 1, imagesSoFar: 0 }).ok).toBe(false)
  })

  it('does not count videos or catalogues against the image cap', () => {
    expect(checkMedia({ type: 'video/webm', bytes: 1_000, durationSeconds: 5, imagesSoFar: 50 })).toEqual({ ok: true, kind: 'video' })
    expect(checkMedia({ type: 'application/pdf', bytes: 1_000, imagesSoFar: 50 })).toEqual({ ok: true, kind: 'catalog' })
  })

  it('takes up to 10 PDF catalogues a stand, 50MB each', () => {
    expect(checkMedia({ type: 'application/pdf', bytes: 20_000_000, imagesSoFar: 0, catalogsSoFar: 9 })).toEqual({ ok: true, kind: 'catalog' })
    expect(checkMedia({ type: 'application/pdf', bytes: 1_000, imagesSoFar: 0, catalogsSoFar: 10 }).ok).toBe(false)
    expect(checkMedia({ type: 'application/pdf', bytes: EXPO_LIMITS.largeFileMaxBytes + 1, imagesSoFar: 0 }).ok).toBe(false)
  })

  it('refuses empty and other files', () => {
    expect(checkMedia({ type: 'image/png', bytes: 0, imagesSoFar: 0 }).ok).toBe(false)
    expect(checkMedia({ type: 'image/svg+xml', bytes: 1_000, imagesSoFar: 0 }).ok).toBe(false)
    expect(checkMedia({ type: 'application/zip', bytes: 1_000, imagesSoFar: 0 }).ok).toBe(false)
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

describe('halls are numbered (owner, 2026-12-09)', () => {
  it('names a booth once it has its place', () => {
    expect(boothLabel(2, 7)).toBe('אולם 2 · ביתן 7')
    expect(boothLabel(null, null)).toBeNull()
  })
})

describe('a catalogue is named after its file', () => {
  it('drops the extension and underscores', () => {
    expect(catalogTitle('קטלוג_מסילות 2027.pdf')).toBe('קטלוג מסילות 2027')
    expect(catalogTitle('.PDF')).toBeNull()
    expect(catalogTitle(`${'א'.repeat(300)}.pdf`)).toHaveLength(120)
  })
})

describe('what a browser may report from a stand', () => {
  it('takes clicks, not what the server records itself', () => {
    expect(isExpoClientEvent('whatsapp')).toBe(true)
    expect(isExpoClientEvent('email_me')).toBe(false)
    expect(isExpoClientEvent('stand_view')).toBe(false)
    expect(isExpoClientEvent(null)).toBe(false)
  })
})

describe('edition times', () => {
  it('reads Israeli winter time (UTC+2) for the first edition', () => {
    expect(israelInstant('2027-01-26', '09:00')?.toISOString()).toBe('2027-01-26T07:00:00.000Z')
  })

  it('follows summer time', () => {
    expect(israelInstant('2027-06-15', '09:00')?.toISOString()).toBe('2027-06-15T06:00:00.000Z')
  })

  it('round-trips through the form', () => {
    expect(israelParts('2027-01-28T19:00:00.000Z')).toEqual({ date: '2027-01-28', time: '21:00' })
  })

  it('refuses malformed input', () => {
    expect(israelInstant('26/01/2027', '09:00')).toBeNull()
    expect(israelInstant('2027-01-26', '9')).toBeNull()
  })
})

describe('the edition form', () => {
  const base = { number: 1, opens_date: '2027-01-26', opens_time: '09:00', closes_date: '2027-01-28', closes_time: '21:00' }

  it('accepts the first edition', () => {
    const parsed = parseEditionInput({ ...base, theme: ' חזרת התערוכות לישראל ', supplier_signup_deadline: '2027-01-05' })
    expect(parsed).toEqual({
      ok: true,
      value: {
        number: 1,
        theme: 'חזרת התערוכות לישראל',
        opens_at: '2027-01-26T07:00:00.000Z',
        closes_at: '2027-01-28T19:00:00.000Z',
        supplier_signup_deadline: '2027-01-05',
        stand_content_deadline: null,
      },
    })
  })

  it('refuses a close before the open', () => {
    expect(parseEditionInput({ ...base, closes_date: '2027-01-25' }).ok).toBe(false)
  })

  it('refuses a bad number or deadline', () => {
    expect(parseEditionInput({ ...base, number: 0 }).ok).toBe(false)
    expect(parseEditionInput({ ...base, stand_content_deadline: 'soon' }).ok).toBe(false)
  })
})

describe('stand files retention (owner, 2026-12-17)', () => {
  const closes = '2027-01-28T20:00:00.000Z'
  const fresh = { purgeWarnedAt: null, mediaPurgedAt: null }

  it('deletes 6 months after the edition closes', () => {
    expect(mediaPurgeDate(closes).toISOString()).toBe('2027-07-28T20:00:00.000Z')
    expect(EXPO_MEDIA_RETENTION_MONTHS).toBe(6)
  })

  it('does nothing until a week before', () => {
    expect(purgeStep(closes, fresh, new Date('2027-07-20T00:00:00Z'))).toBe('none')
  })

  it('warns a week before, then waits', () => {
    expect(purgeStep(closes, fresh, new Date('2027-07-22T06:00:00Z'))).toBe('warn')
    const warned = { purgeWarnedAt: '2027-07-22T06:00:00Z', mediaPurgedAt: null }
    expect(purgeStep(closes, warned, new Date('2027-07-25T06:00:00Z'))).toBe('none')
  })

  it('deletes on the day once warned', () => {
    const warned = { purgeWarnedAt: '2027-07-21T06:00:00Z', mediaPurgedAt: null }
    expect(purgeStep(closes, warned, new Date('2027-07-29T06:00:00Z'))).toBe('purge')
  })

  it('never deletes without a full week of warning', () => {
    expect(purgeStep(closes, fresh, new Date('2027-09-01T06:00:00Z'))).toBe('warn')
    const late = { purgeWarnedAt: '2027-09-01T06:00:00Z', mediaPurgedAt: null }
    expect(purgeStep(closes, late, new Date('2027-09-05T06:00:00Z'))).toBe('none')
    expect(purgeStep(closes, late, new Date(`2027-09-0${1 + EXPO_PURGE_WARN_DAYS}T06:00:00Z`))).toBe('purge')
  })

  it('does nothing once purged', () => {
    expect(purgeStep(closes, { purgeWarnedAt: '2027-07-21T06:00:00Z', mediaPurgedAt: '2027-07-29T06:00:00Z' }, new Date('2027-12-01T00:00:00Z'))).toBe('none')
  })
})
