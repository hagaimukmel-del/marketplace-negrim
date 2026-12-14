import { describe, expect, it } from 'vitest'
import {
  CONSENT_VERSION,
  csvCell,
  parseVote,
  summarize,
  targetProgress,
  toCsv,
  utmFromParams,
  utmQuery,
  DEFAULT_TARGETS,
  type EventRow,
  type ResponseRow,
} from './expo-survey'

const VID = '3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90'
const base = { visitorId: VID, audience: 'supplier', answer: 'yes', page: 'landing', elapsed: 5000 }

describe('parseVote', () => {
  it('accepts a bare vote and leaves every detail untouched', () => {
    const result = parseVote(base)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.answer).toBe('yes')
    expect(result.value.phone).toBeUndefined()
    expect(result.value.interests).toBeUndefined()
  })

  it('rejects an unknown audience, answer or visitor id', () => {
    expect(parseVote({ ...base, audience: 'admin' }).ok).toBe(false)
    expect(parseVote({ ...base, answer: 'definitely' }).ok).toBe(false)
    expect(parseVote({ ...base, visitorId: 'abc' }).ok).toBe(false)
  })

  it('flags the honeypot and a too-fast vote as a bot', () => {
    expect(parseVote({ ...base, website: 'http://spam' })).toMatchObject({ ok: false, bot: true })
    expect(parseVote({ ...base, elapsed: 100 })).toMatchObject({ ok: false, bot: true })
  })

  it('drops interests and reasons that are not in the lists', () => {
    const result = parseVote({ ...base, audience: 'carpenter', interests: ['hardware', 'hack', 'hardware', 42] })
    expect(result.ok && result.value.interests).toEqual(['hardware'])
    const no = parseVote({ ...base, answer: 'no', reasons: ['no_time', 'see_real'] })
    // see_real is a carpenter reason, not a supplier one.
    expect(no.ok && no.value.reasons).toEqual(['no_time'])
  })

  it('takes a phone or an email, and needs at least one', () => {
    const phone = parseVote({ ...base, contactName: 'דנה', phone: '+972 50-123-4567' })
    expect(phone.ok && phone.value.phone).toBe('0501234567')
    expect(parseVote({ ...base, contactName: 'דנה', phone: '' })).toMatchObject({ ok: false })
    expect(parseVote({ ...base, phone: '12' })).toMatchObject({ ok: false })
    expect(parseVote({ ...base, email: 'not-an-email' })).toMatchObject({ ok: false })
  })

  it('reads the carpenter "phone or email" box either way', () => {
    const email = parseVote({ ...base, audience: 'carpenter', contact: 'Dana@Example.co.il' })
    expect(email.ok && email.value.email).toBe('dana@example.co.il')
    const phone = parseVote({ ...base, audience: 'carpenter', contact: '052-1234567' })
    expect(phone.ok && phone.value.phone).toBe('0521234567')
  })

  it('consent is never assumed', () => {
    const without = parseVote({ ...base, phone: '0501234567' })
    expect(without.ok && without.value.consent).toBe(false)
    const withConsent = parseVote({ ...base, phone: '0501234567', consent: true })
    expect(withConsent.ok && withConsent.value.consent).toBe(true)
    expect(withConsent.ok && withConsent.value.wantsUpdates).toBe(true)
    expect(parseVote({ ...base, phone: '0501234567', consent: 'yes' }).ok && (parseVote({ ...base, phone: '0501234567', consent: 'yes' }) as { value: { consent: boolean } }).value.consent).toBe(false)
  })

  it('keeps supplier-only fields away from carpenters', () => {
    const result = parseVote({ ...base, audience: 'carpenter', field: 'hardware', wantsToShow: 'x' })
    expect(result.ok && result.value.field).toBeUndefined()
    expect(result.ok && result.value.wantsToShow).toBeUndefined()
  })
})

describe('utm', () => {
  it('cleans values and carries them between pages', () => {
    const utm = utmFromParams({ utm_source: 'Instagram', utm_medium: 'organic', utm_campaign: 'expo_validation', utm_content: '<script>' })
    expect(utm).toEqual({ source: 'instagram', medium: 'organic', campaign: 'expo_validation', content: 'script' })
    expect(utmQuery(utm, { audience: 'supplier' })).toBe('?audience=supplier&utm_source=instagram&utm_medium=organic&utm_campaign=expo_validation&utm_content=script')
  })
})

describe('csv', () => {
  it('defuses formulas, quotes commas and starts with a BOM', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(csvCell('+972')).toBe("'+972")
    expect(csvCell('א, ב')).toBe('"א, ב"')
    expect(toCsv(['שם'], [['דנה']]).startsWith('﻿שם\r\nדנה')).toBe(true)
  })
})

function response(over: Partial<ResponseRow>): ResponseRow {
  return {
    id: crypto.randomUUID(), visitor_id: crypto.randomUUID(), audience: 'carpenter', answer: 'yes', interests: [], reasons: [], reason_other: null,
    field: null, wants_to_show: null, contact_name: null, business_name: null, phone: null, email: null, notes: null, wants_updates: false,
    consent_at: null, consent_version: null, utm_source: null, utm_medium: null, utm_campaign: null, utm_content: null, landing_page: 'landing',
    saw_about: false, status: 'new', admin_note: null, created_at: '2026-12-10T10:00:00Z', updated_at: '2026-12-10T10:00:00Z', ...over,
  }
}

describe('summarize', () => {
  it('counts per audience, separates interest from commitment, and ranks channels by quality', () => {
    const a = response({ audience: 'supplier', answer: 'yes', phone: '0501234567', consent_at: 'x', consent_version: CONSENT_VERSION, utm_source: 'whatsapp', utm_medium: 'direct', field: 'hardware' })
    const b = response({ audience: 'supplier', answer: 'yes', status: 'committed', utm_source: 'whatsapp', utm_medium: 'direct' })
    const c = response({ audience: 'carpenter', answer: 'yes', interests: ['hardware', 'machines'], saw_about: true, email: 'a@b.co', wants_updates: true })
    const d = response({ audience: 'carpenter', answer: 'no', reasons: ['no_time'] })
    const events: EventRow[] = [
      { visitor_id: a.visitor_id, audience: 'supplier', event: 'expo_landing_view', detail: null, utm_source: 'whatsapp', utm_medium: 'direct' },
      { visitor_id: b.visitor_id, audience: 'supplier', event: 'expo_landing_view', detail: null, utm_source: 'whatsapp', utm_medium: 'direct' },
      { visitor_id: 'x', audience: 'supplier', event: 'expo_landing_view', detail: null, utm_source: 'facebook', utm_medium: 'group' },
      { visitor_id: c.visitor_id, audience: 'carpenter', event: 'expo_about_view', detail: null, utm_source: null, utm_medium: null },
      { visitor_id: c.visitor_id, audience: 'carpenter', event: 'expo_landing_view', detail: null, utm_source: null, utm_medium: null },
    ]
    const s = summarize([a, b, c, d], events, DEFAULT_TARGETS)
    expect(s.byAudience.supplier).toMatchObject({ visitors: 3, votes: 2, yes: 2, contacts: 1, committed: 1 })
    expect(s.byAudience.carpenter).toMatchObject({ visitors: 1, votes: 2, yes: 1, no: 1, aboutVisitors: 1, votesAfterAbout: 1, positiveAfterAbout: 1 })
    expect(s.channels[0]).toMatchObject({ channel: 'whatsapp / direct', visitors: 2, votes: 2, contactsWithConsent: 1, committed: 1 })
    expect(s.channels.find((row) => row.channel === 'facebook / group')).toMatchObject({ visitors: 1, votes: 0 })
    expect(s.carpenterInterests.map((row) => row.key)).toEqual(['hardware', 'machines'])
    expect(s.reasons.carpenter).toEqual([{ key: 'no_time', label: 'אין לי זמן לתערוכה', count: 1 }])

    const progress = targetProgress(s, [a, b, c, d])
    // A "yes" is interest; only the operator's status makes a committed supplier.
    expect(progress).toEqual({ suppliers_interested: 2, suppliers_committed: 1, carpenters_yes: 1, carpenters_contact: 1 })
  })

  it('counts the shared entry page apart from the two audiences', () => {
    const events: EventRow[] = [
      { visitor_id: 'v1', audience: null, event: 'expo_landing_view', detail: 'entry', utm_source: 'whatsapp', utm_medium: 'direct' },
      { visitor_id: 'v1', audience: null, event: 'expo_landing_view', detail: 'entry', utm_source: 'whatsapp', utm_medium: 'direct' },
      { visitor_id: 'v2', audience: null, event: 'expo_landing_view', detail: 'entry', utm_source: null, utm_medium: null },
      { visitor_id: 'v1', audience: 'carpenter', event: 'expo_audience_selected', detail: 'entry', utm_source: null, utm_medium: null },
      { visitor_id: 'v1', audience: 'carpenter', event: 'expo_landing_view', detail: null, utm_source: 'whatsapp', utm_medium: 'direct' },
    ]
    const s = summarize([], events, DEFAULT_TARGETS)
    expect(s.entry).toEqual({ visitors: 2, toSupplier: 0, toCarpenter: 1 })
    // The entry view has no audience, so it does not inflate either side's visitors.
    expect(s.byAudience.carpenter.visitors).toBe(1)
    expect(s.byAudience.supplier.visitors).toBe(0)
  })
})
