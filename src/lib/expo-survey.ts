/**
 * The exhibition demand check (/expo/suppliers, /expo/carpenters, /expo/about).
 *
 * Before the carpentry exhibition is built, three public pages ask suppliers
 * whether they would exhibit and carpenters whether they would visit. This file
 * holds what both the pages and the server need: the closed lists (answers,
 * interests, reasons, follow-up statuses), the consent wording and its version,
 * and the validation of what a visitor sends. The server trusts nothing else:
 * every value that is not in a list here is dropped.
 *
 * Safe in the browser: no imports with secrets, no server-only.
 */

export type Audience = 'supplier' | 'carpenter'
export type Answer = 'yes' | 'maybe' | 'no'
export type SurveyPage = 'landing' | 'about'

export const AUDIENCES: Audience[] = ['supplier', 'carpenter']
export const ANSWERS: Answer[] = ['yes', 'maybe', 'no']

export function isAudience(value: unknown): value is Audience {
  return value === 'supplier' || value === 'carpenter'
}
export function isAnswer(value: unknown): value is Answer {
  return value === 'yes' || value === 'maybe' || value === 'no'
}
export function isSurveyPage(value: unknown): value is SurveyPage {
  return value === 'landing' || value === 'about'
}

export const ANSWER_LABELS: Record<Audience, Record<Answer, string>> = {
  supplier: { yes: 'כן, אשמח להשתתף', maybe: 'אולי, אשמח לקבל פרטים נוספים', no: 'לא רלוונטי עבורי' },
  carpenter: { yes: 'כן, בהחלט הייתי נכנס', maybe: 'אולי, תלוי בספקים ובתוכן', no: 'לא מעניין אותי' },
}

/** Short labels for the operator's tables. */
export const ANSWER_SHORT: Record<Answer, string> = { yes: 'כן', maybe: 'אולי', no: 'לא' }
export const AUDIENCE_LABEL: Record<Audience, string> = { supplier: 'ספק', carpenter: 'נגר' }

/** What a carpenter would most like to see (several may be picked). */
export const INTERESTS: [string, string][] = [
  ['boards', 'לוחות וחומרי גלם'],
  ['hardware', 'פרזול ומנגנונים'],
  ['machines', 'מכונות נגרות'],
  ['tools', 'כלי עבודה'],
  ['adhesives', 'דבקים וחומרי תחזוקה'],
  ['software', 'תוכנות לנגרות'],
  ['ai', 'בינה מלאכותית וטכנולוגיות חדשות'],
  ['methods', 'שיטות עבודה ופתרונות מקצועיים'],
  ['design', 'חידושים בעיצוב ובחומרים'],
  ['talks', 'הרצאות מקצועיות'],
  ['metzion', 'מציאון: ציוד, מכונות ועודפים'],
  ['other', 'אחר'],
]

/** A supplier's line of business, picked from a list so the operator can count it. */
export const SUPPLIER_FIELDS: [string, string][] = [
  ['boards', 'לוחות וחומרי גלם'],
  ['hardware', 'פרזול ומנגנונים'],
  ['machines', 'מכונות נגרות'],
  ['tools', 'כלי עבודה'],
  ['adhesives', 'דבקים וחומרי תחזוקה'],
  ['software', 'תוכנות וטכנולוגיה'],
  ['design', 'עיצוב, ציפויים וחומרי גמר'],
  ['services', 'שירותים לנגריות'],
  ['other', 'אחר'],
]

export const REASONS: Record<Audience, [string, string][]> = {
  supplier: [
    ['no_belief', 'לא מאמין בתערוכות דיגיטליות'],
    ['no_time', 'אין לי זמן להתעסק בזה'],
    ['few_carpenters', 'לא בטוח שיהיו מספיק נגרים'],
    ['nothing_new', 'אין לי כרגע מוצרים חדשים להציג'],
    ['prefer_physical', 'מעדיף תערוכות פיזיות'],
    ['other', 'סיבה אחרת'],
  ],
  carpenter: [
    ['see_real', 'מעדיף לראות מוצרים במציאות'],
    ['no_time', 'אין לי זמן לתערוכה'],
    ['fixed_suppliers', 'אני עובד עם ספקים קבועים'],
    ['not_digital', 'לא מתחבר לתערוכות דיגיטליות'],
    ['depends_suppliers', 'תלוי באיכות ובכמות הספקים'],
    ['other', 'סיבה אחרת'],
  ],
}

/** The operator's follow-up on a response. Set only in /admin, never by the visitor. */
export const STATUSES: [string, string][] = [
  ['new', 'חדש'],
  ['not_contacted', 'טרם נוצר קשר'],
  ['contacted', 'נוצר קשר'],
  ['interested', 'מתעניין'],
  ['committed', 'אישר השתתפות עקרונית'],
  ['not_relevant', 'לא רלוונטי'],
  ['no_answer', 'לא עונה'],
]
export type SurveyStatus = 'new' | 'not_contacted' | 'contacted' | 'interested' | 'committed' | 'not_relevant' | 'no_answer'
export function isStatus(value: unknown): value is SurveyStatus {
  return typeof value === 'string' && STATUSES.some(([key]) => key === value)
}

export const TARGET_KEYS = ['suppliers_interested', 'suppliers_committed', 'carpenters_yes', 'carpenters_contact'] as const
export type TargetKey = (typeof TARGET_KEYS)[number]
export const TARGET_LABELS: Record<TargetKey, string> = {
  suppliers_interested: 'ספקים שהביעו עניין',
  suppliers_committed: 'ספקים שאישרו השתתפות עקרונית בשיחה',
  carpenters_yes: 'נגרים שהצביעו בחיוב',
  carpenters_contact: 'נגרים שהשאירו פרטים לעדכון',
}
export const DEFAULT_TARGETS: Record<TargetKey, number> = {
  suppliers_interested: 10,
  suppliers_committed: 6,
  carpenters_yes: 50,
  carpenters_contact: 30,
}
export function isTargetKey(value: unknown): value is TargetKey {
  return typeof value === 'string' && (TARGET_KEYS as readonly string[]).includes(value)
}

/**
 * The consent line, word for word, and its version. A change to the wording
 * gets a new version, so every stored consent says which text it answered.
 */
export const CONSENT_TEXT = 'אני מסכים ש-NAGARIM B2B תיצור איתי קשר בנושא תערוכת הנגרות המתוכננת.'
export const CONSENT_VERSION = 'expo-2026-12-v1'

/** Months the survey data is kept after the check ends (owner, 2026-12-09). Shown in /terms#privacy. */
export const EXPO_SURVEY_RETENTION_MONTHS = 6

/** Events the browser may report. Votes and contact are recorded by the server itself. */
export const CLIENT_EVENTS = [
  'expo_landing_view',
  'expo_about_view',
  'expo_audience_selected',
  'expo_interest_selected',
  'expo_contact_form_opened',
  'expo_faq_opened',
  'expo_main_site_clicked',
] as const
export type ClientEvent = (typeof CLIENT_EVENTS)[number]
export type ServerEvent = 'expo_vote_submitted' | 'expo_vote_updated' | 'expo_contact_submitted' | 'expo_contact_consent_given'
export type SurveyEvent = ClientEvent | ServerEvent
export function isClientEvent(value: unknown): value is ClientEvent {
  return typeof value === 'string' && (CLIENT_EVENTS as readonly string[]).includes(value)
}

/** Fewer milliseconds than this between showing the page and voting reads as a bot. */
export const MIN_ELAPSED_MS = 1200

export interface Utm {
  source: string | null
  medium: string | null
  campaign: string | null
  content: string | null
}
export const NO_UTM: Utm = { source: null, medium: null, campaign: null, content: null }

/** One UTM value cut to a safe alphabet and length, as lib/landing-ref does. */
export function cleanUtmValue(value: unknown): string | null {
  const raw = Array.isArray(value) ? value[0] : value
  if (typeof raw !== 'string') return null
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9֐-׿._-]/g, '')
    .slice(0, 60)
  return cleaned || null
}

export function cleanUtm(input: unknown): Utm {
  const value = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  return {
    source: cleanUtmValue(value.source),
    medium: cleanUtmValue(value.medium),
    campaign: cleanUtmValue(value.campaign),
    content: cleanUtmValue(value.content),
  }
}

/** The UTM fields of a page's query string. */
export function utmFromParams(params: Record<string, string | string[] | undefined>): Utm {
  return cleanUtm({
    source: params.utm_source,
    medium: params.utm_medium,
    campaign: params.utm_campaign,
    content: params.utm_content,
  })
}

export function hasUtm(utm: Utm): boolean {
  return Boolean(utm.source || utm.medium || utm.campaign || utm.content)
}

/** The query string that carries UTM (and the audience) between the pages. */
export function utmQuery(utm: Utm, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams(extra)
  if (utm.source) params.set('utm_source', utm.source)
  if (utm.medium) params.set('utm_medium', utm.medium)
  if (utm.campaign) params.set('utm_campaign', utm.campaign)
  if (utm.content) params.set('utm_content', utm.content)
  const query = params.toString()
  return query ? `?${query}` : ''
}

/** "instagram / organic", or "ישיר" for a visit without UTM. */
export function channelLabel(source: string | null, medium: string | null): string {
  if (!source && !medium) return 'ישיר'
  return [source, medium].filter(Boolean).join(' / ')
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function isVisitorId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value)
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.replace(/\s+/g, ' ').trim()
  return trimmed ? trimmed.slice(0, max) : null
}

function picks(value: unknown, list: [string, string][], max: number): string[] | null {
  if (!Array.isArray(value)) return null
  const keys = new Set(list.map(([key]) => key))
  return [...new Set(value.filter((item): item is string => typeof item === 'string' && keys.has(item)))].slice(0, max)
}

/** Israeli phone digits, "0501234567"; null when it cannot be one. */
export function cleanPhone(raw: string | null): string | null {
  if (!raw) return null
  let digits = raw.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.startsWith('972')) digits = `0${digits.slice(3)}`
  return /^0[2-9]\d{7,8}$/.test(digits) ? digits : null
}

export function cleanEmail(raw: string | null): string | null {
  if (!raw) return null
  const email = raw.trim().toLowerCase().slice(0, 160)
  return EMAIL.test(email) ? email : null
}

/** What the vote endpoint accepts, after cleaning. Fields left undefined are not changed. */
export interface VoteInput {
  visitorId: string
  audience: Audience
  answer: Answer
  page: SurveyPage
  utm: Utm
  interests?: string[]
  reasons?: string[]
  reasonOther?: string | null
  field?: string | null
  wantsToShow?: string | null
  contactName?: string | null
  businessName?: string | null
  phone?: string | null
  email?: string | null
  notes?: string | null
  wantsUpdates?: boolean
  consent?: boolean
}

export type VoteParse = { ok: true; value: VoteInput } | { ok: false; error: string; bot?: boolean }

/**
 * Validates a vote or its follow-up details. The same call serves both: the
 * vote is saved on the first click, the optional details come later with the
 * same visitor and audience and fill in the same row.
 */
export function parseVote(body: unknown): VoteParse {
  if (!body || typeof body !== 'object') return { ok: false, error: 'בקשה לא תקינה' }
  const input = body as Record<string, unknown>

  // Honeypot: a field people never see. Anything in it is a script.
  if (typeof input.website === 'string' && input.website.trim() !== '') return { ok: false, error: 'בקשה לא תקינה', bot: true }
  if (typeof input.elapsed === 'number' && input.elapsed < MIN_ELAPSED_MS) return { ok: false, error: 'בקשה לא תקינה', bot: true }

  if (!isVisitorId(input.visitorId)) return { ok: false, error: 'בקשה לא תקינה' }
  if (!isAudience(input.audience)) return { ok: false, error: 'בקשה לא תקינה' }
  if (!isAnswer(input.answer)) return { ok: false, error: 'בקשה לא תקינה' }

  const audience = input.audience
  const value: VoteInput = {
    visitorId: input.visitorId,
    audience,
    answer: input.answer,
    page: isSurveyPage(input.page) ? input.page : 'landing',
    utm: cleanUtm(input.utm),
  }

  if ('interests' in input && audience === 'carpenter') value.interests = picks(input.interests, INTERESTS, INTERESTS.length) ?? []
  if ('reasons' in input) value.reasons = picks(input.reasons, REASONS[audience], REASONS[audience].length) ?? []
  if ('reasonOther' in input) value.reasonOther = text(input.reasonOther, 300)
  if ('field' in input && audience === 'supplier') {
    const field = typeof input.field === 'string' && SUPPLIER_FIELDS.some(([key]) => key === input.field) ? input.field : null
    value.field = field
  }
  if ('wantsToShow' in input && audience === 'supplier') value.wantsToShow = text(input.wantsToShow, 600)
  if ('notes' in input) value.notes = text(input.notes, 600)

  const hasContact = 'contactName' in input || 'businessName' in input || 'phone' in input || 'email' in input || 'contact' in input
  if (hasContact) {
    value.contactName = text(input.contactName, 80)
    value.businessName = text(input.businessName, 120)

    let phoneRaw = text(input.phone, 30)
    let emailRaw = text(input.email, 160)
    // The carpenter form has one box, "phone or email".
    const either = text(input.contact, 160)
    if (either) {
      if (either.includes('@')) emailRaw = either
      else phoneRaw = either
    }
    const phone = cleanPhone(phoneRaw)
    const email = cleanEmail(emailRaw)
    if (phoneRaw && !phone) return { ok: false, error: 'מספר הטלפון לא נראה תקין' }
    if (emailRaw && !email) return { ok: false, error: 'כתובת המייל לא נראית תקינה' }
    if (!phone && !email) return { ok: false, error: 'צריך טלפון או מייל, אחד מהם מספיק' }
    value.phone = phone
    value.email = email
    // One checkbox answers both "shall we contact you / update you" and the
    // consent, so the visitor is never asked the same thing twice.
    value.consent = input.consent === true
    value.wantsUpdates = value.consent
  }

  return { ok: true, value }
}

/** Escapes one CSV cell, and defuses a leading = + - @ so Excel never runs it as a formula. */
export function csvCell(value: unknown): string {
  let cell = value === null || value === undefined ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(cell)) cell = `'${cell}`
  return /[",\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell
}

/** A whole CSV with a UTF-8 BOM, so Excel opens the Hebrew correctly. */
export function toCsv(header: string[], rows: unknown[][]): string {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(','))
  return `﻿${lines.join('\r\n')}\r\n`
}

/* ------------------------------------------------------------------------ */
/* The operator's summary, computed from the rows. Pure, so it is tested.    */
/* ------------------------------------------------------------------------ */

export interface ResponseRow {
  id: string
  visitor_id: string
  audience: Audience
  answer: Answer
  interests: string[]
  reasons: string[]
  reason_other: string | null
  field: string | null
  wants_to_show: string | null
  contact_name: string | null
  business_name: string | null
  phone: string | null
  email: string | null
  notes: string | null
  wants_updates: boolean
  consent_at: string | null
  consent_version: string | null
  utm_source: string | null
  utm_medium: string | null
  utm_campaign: string | null
  utm_content: string | null
  landing_page: SurveyPage | null
  saw_about: boolean
  status: SurveyStatus
  admin_note: string | null
  created_at: string
  updated_at: string
}

export interface EventRow {
  visitor_id: string
  audience: Audience | null
  event: SurveyEvent
  detail: string | null
  utm_source: string | null
  utm_medium: string | null
}

export function hasContact(row: Pick<ResponseRow, 'phone' | 'email'>): boolean {
  return Boolean(row.phone || row.email)
}

export interface AudienceSummary {
  visitors: number
  votes: number
  yes: number
  maybe: number
  no: number
  contacts: number
  aboutVisitors: number
  votesAfterAbout: number
  /** "yes" or "maybe" among those who read the explanation, and those who did not. */
  positiveAfterAbout: number
  positiveWithoutAbout: number
  committed: number
}

export interface ChannelRow {
  channel: string
  visitors: number
  votes: number
  positive: number
  contactsWithConsent: number
  interested: number
  committed: number
}

export interface CountRow {
  key: string
  label: string
  count: number
}

export interface SurveySummary {
  byAudience: Record<Audience, AudienceSummary>
  channels: ChannelRow[]
  carpenterInterests: CountRow[]
  supplierFields: CountRow[]
  reasons: Record<Audience, CountRow[]>
  freeText: { audience: Audience; text: string; at: string }[]
  targets: Record<TargetKey, number>
  /** The shared entry page (/expo): who opened it and which side they picked. */
  entry: { visitors: number; toSupplier: number; toCarpenter: number }
}

/** The `detail` the shared entry page (/expo) puts on its view and on the audience it sends to. */
export const ENTRY_DETAIL = 'entry'

function emptyAudience(): AudienceSummary {
  return { visitors: 0, votes: 0, yes: 0, maybe: 0, no: 0, contacts: 0, aboutVisitors: 0, votesAfterAbout: 0, positiveAfterAbout: 0, positiveWithoutAbout: 0, committed: 0 }
}

function countBy(list: string[], labels: [string, string][]): CountRow[] {
  const counts = new Map<string, number>()
  for (const key of list) counts.set(key, (counts.get(key) ?? 0) + 1)
  return labels
    .map(([key, label]) => ({ key, label, count: counts.get(key) ?? 0 }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count)
}

const VIEW_EVENTS = new Set<SurveyEvent>(['expo_landing_view', 'expo_about_view'])

/**
 * The numbers on /admin/expo-survey. Visitors are distinct anonymous ids that
 * opened a page, so they are an estimate: cleared storage or a second device
 * counts twice. Test rows (the operator's own visits) are filtered out before.
 */
export function summarize(responses: ResponseRow[], events: EventRow[], targets: Record<TargetKey, number>): SurveySummary {
  const byAudience: Record<Audience, AudienceSummary> = { supplier: emptyAudience(), carpenter: emptyAudience() }

  const visitors: Record<Audience, Set<string>> = { supplier: new Set(), carpenter: new Set() }
  const aboutVisitors: Record<Audience, Set<string>> = { supplier: new Set(), carpenter: new Set() }
  // A visitor's channel: the first view that carried one, else direct.
  const channelOf = new Map<string, string>()
  const channelVisitors = new Map<string, Set<string>>()

  const entryVisitors = new Set<string>()
  const entryChoice: Record<Audience, Set<string>> = { supplier: new Set(), carpenter: new Set() }

  for (const event of events) {
    if (event.detail === ENTRY_DETAIL) {
      if (event.event === 'expo_landing_view') entryVisitors.add(event.visitor_id)
      if (event.event === 'expo_audience_selected' && event.audience) entryChoice[event.audience].add(event.visitor_id)
    }
    if (!VIEW_EVENTS.has(event.event) || !event.audience) continue
    visitors[event.audience].add(event.visitor_id)
    if (event.event === 'expo_about_view') aboutVisitors[event.audience].add(event.visitor_id)
    const channel = channelLabel(event.utm_source, event.utm_medium)
    if (!channelOf.has(event.visitor_id) || (channelOf.get(event.visitor_id) === 'ישיר' && channel !== 'ישיר')) {
      channelOf.set(event.visitor_id, channel)
    }
  }
  for (const [visitor, channel] of channelOf) {
    if (!channelVisitors.has(channel)) channelVisitors.set(channel, new Set())
    channelVisitors.get(channel)!.add(visitor)
  }

  const channels = new Map<string, ChannelRow>()
  const channelRow = (channel: string): ChannelRow => {
    if (!channels.has(channel)) {
      channels.set(channel, { channel, visitors: channelVisitors.get(channel)?.size ?? 0, votes: 0, positive: 0, contactsWithConsent: 0, interested: 0, committed: 0 })
    }
    return channels.get(channel)!
  }
  for (const channel of channelVisitors.keys()) channelRow(channel)

  const interests: string[] = []
  const fields: string[] = []
  const reasons: Record<Audience, string[]> = { supplier: [], carpenter: [] }
  const freeText: SurveySummary['freeText'] = []

  for (const row of responses) {
    const summary = byAudience[row.audience]
    summary.votes++
    summary[row.answer]++
    const positive = row.answer !== 'no'
    if (hasContact(row)) summary.contacts++
    if (row.saw_about) {
      summary.votesAfterAbout++
      if (positive) summary.positiveAfterAbout++
    } else if (positive) {
      summary.positiveWithoutAbout++
    }
    if (row.status === 'committed') summary.committed++

    const channel = channelRow(row.utm_source || row.utm_medium ? channelLabel(row.utm_source, row.utm_medium) : (channelOf.get(row.visitor_id) ?? 'ישיר'))
    channel.votes++
    if (positive) channel.positive++
    if (hasContact(row) && row.consent_at) channel.contactsWithConsent++
    if (row.status === 'interested' || row.status === 'committed') channel.interested++
    if (row.status === 'committed') channel.committed++

    if (row.audience === 'carpenter' && positive) interests.push(...row.interests)
    if (row.audience === 'supplier' && positive && row.field) fields.push(row.field)
    if (row.answer === 'no') reasons[row.audience].push(...row.reasons)
    for (const note of [row.reason_other, row.wants_to_show, row.notes]) {
      if (note) freeText.push({ audience: row.audience, text: note, at: row.updated_at })
    }
  }

  for (const audience of AUDIENCES) {
    byAudience[audience].visitors = visitors[audience].size
    byAudience[audience].aboutVisitors = aboutVisitors[audience].size
  }

  return {
    byAudience,
    channels: [...channels.values()].sort((a, b) => b.contactsWithConsent - a.contactsWithConsent || b.positive - a.positive || b.visitors - a.visitors),
    carpenterInterests: countBy(interests, INTERESTS),
    supplierFields: countBy(fields, SUPPLIER_FIELDS),
    reasons: { supplier: countBy(reasons.supplier, REASONS.supplier), carpenter: countBy(reasons.carpenter, REASONS.carpenter) },
    freeText: freeText.sort((a, b) => b.at.localeCompare(a.at)),
    targets,
    entry: { visitors: entryVisitors.size, toSupplier: entryChoice.supplier.size, toCarpenter: entryChoice.carpenter.size },
  }
}

/** Where the four goals stand. Committed suppliers come only from the operator's status. */
export function targetProgress(summary: SurveySummary, responses: ResponseRow[]): Record<TargetKey, number> {
  const suppliers = responses.filter((row) => row.audience === 'supplier')
  const carpenters = responses.filter((row) => row.audience === 'carpenter')
  return {
    suppliers_interested: suppliers.filter((row) => row.answer !== 'no').length,
    suppliers_committed: summary.byAudience.supplier.committed,
    carpenters_yes: carpenters.filter((row) => row.answer === 'yes').length,
    carpenters_contact: carpenters.filter((row) => hasContact(row) && row.wants_updates).length,
  }
}

/** "37%" or "—" when there is nothing to divide by. */
export function percent(part: number, whole: number): string {
  if (!whole) return '—'
  return `${Math.round((part / whole) * 100)}%`
}

export function labelOf(list: [string, string][], key: string | null): string {
  if (!key) return ''
  return list.find(([k]) => k === key)?.[1] ?? key
}
