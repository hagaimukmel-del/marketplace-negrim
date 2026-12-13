import 'server-only'

import { createHash } from 'node:crypto'
import { getSupabaseAdmin } from './supabase-admin'
import type { Database } from './database.types'
import { isAdmin } from './admin-auth'
import { checkRateLimit, getClientIP } from './rate-limit'
import {
  CONSENT_VERSION,
  DEFAULT_TARGETS,
  TARGET_KEYS,
  isTargetKey,
  type Answer,
  type Audience,
  type EventRow,
  type ResponseRow,
  type SurveyEvent,
  type SurveyPage,
  type SurveyStatus,
  type TargetKey,
  type Utm,
  type VoteInput,
} from './expo-survey'

/**
 * Server side of the exhibition demand check: the switch, saving votes,
 * measurement events, flood limits, and what /admin/expo-survey reads.
 *
 * The switch is EXPO_SURVEY_OPEN, an environment variable like WORK_BOARD_OPEN.
 * It is separate from the exhibition module's own door: opening this check
 * opens three pages and nothing else. While it is off the pages answer 404,
 * except to the operator, who previews them.
 */
export function expoSurveyOpen(): boolean {
  return process.env.EXPO_SURVEY_OPEN === 'true'
}

/** Who may see the pages now, and whether this visit is the operator's own (a test). */
export async function expoSurveyViewer(): Promise<{ visible: boolean; preview: boolean; admin: boolean }> {
  const admin = await isAdmin()
  const open = expoSurveyOpen()
  return { visible: open || admin, preview: admin && !open, admin }
}

/**
 * A salted one-way hash of the caller's address. Kept only to count requests
 * per network for the flood limit; the address itself is never stored.
 */
export function ipHash(request: Request): string {
  const salt = process.env.ADMIN_SECRET ?? 'expo-survey'
  return createHash('sha256').update(`${salt}:expo:${getClientIP(request)}`).digest('hex').slice(0, 32)
}

const HOUR = 60 * 60 * 1000
const MAX_VOTES_PER_HOUR = 20
const MAX_EVENTS_PER_HOUR = 300

/**
 * The flood limit. The memory counter is the cheap first gate; behind it the
 * rows this network wrote in the last hour, because each Vercel instance and
 * every cold start counts its memory from zero. A failed count lets the
 * request through: refusing an honest vote is worse than one extra row.
 */
export async function withinLimit(kind: 'vote' | 'event', hash: string): Promise<boolean> {
  const memory = checkRateLimit(`expo-${kind}:${hash}`, kind === 'vote' ? 'expoVote' : 'expoEvent')
  if (!memory.allowed) return false
  const since = new Date(Date.now() - HOUR).toISOString()
  const supabase = getSupabaseAdmin()
  try {
    if (kind === 'vote') {
      const { count, error } = await supabase
        .from('expo_survey_responses')
        .select('id', { count: 'exact', head: true })
        .eq('ip_hash', hash)
        .gte('updated_at', since)
      return error ? true : (count ?? 0) < MAX_VOTES_PER_HOUR
    }
    const { count, error } = await supabase
      .from('expo_survey_events')
      .select('id', { count: 'exact', head: true })
      .eq('ip_hash', hash)
      .gte('created_at', since)
    return error ? true : (count ?? 0) < MAX_EVENTS_PER_HOUR
  } catch {
    return true
  }
}

interface EventInput {
  visitorId: string
  event: SurveyEvent
  audience: Audience | null
  page: SurveyPage | null
  answer?: Answer | null
  detail?: string | null
  utm: Utm
  isTest: boolean
  ipHash: string
}

export async function recordEvent(input: EventInput): Promise<void> {
  const { error } = await getSupabaseAdmin().from('expo_survey_events').insert({
    visitor_id: input.visitorId,
    event: input.event,
    audience: input.audience,
    page: input.page,
    answer: input.answer ?? null,
    detail: input.detail ?? null,
    utm_source: input.utm.source,
    utm_medium: input.utm.medium,
    utm_campaign: input.utm.campaign,
    utm_content: input.utm.content,
    is_test: input.isTest,
    ip_hash: input.ipHash,
  })
  if (error) console.error('[expo-survey] event not saved:', error.message)
}

export type SaveResult = { ok: true; updated: boolean } | { ok: false; error: string }

/**
 * Saves a vote, or the details that follow it, as one row per visitor and
 * audience. A visitor who votes again (on the explanation page, or changing
 * their mind) updates that row; the vote event says which happened.
 */
export async function saveVote(input: VoteInput, meta: { ipHash: string; isTest: boolean }): Promise<SaveResult> {
  const supabase = getSupabaseAdmin()
  const { data: existing, error: readError } = await supabase
    .from('expo_survey_responses')
    .select('id, answer, consent_at, utm_source, utm_medium, utm_campaign, utm_content, landing_page, saw_about')
    .eq('visitor_id', input.visitorId)
    .eq('audience', input.audience)
    .maybeSingle()
  if (readError) {
    console.error('[expo-survey] read failed:', readError.message)
    return { ok: false, error: 'לא הצלחנו לשמור כרגע. נסו שוב בעוד רגע.' }
  }

  // Did this visitor open the explanation page before voting?
  let sawAbout = existing?.saw_about ?? false
  if (!sawAbout) {
    if (input.page === 'about') sawAbout = true
    else {
      const { count } = await supabase
        .from('expo_survey_events')
        .select('id', { count: 'exact', head: true })
        .eq('visitor_id', input.visitorId)
        .eq('event', 'expo_about_view')
      sawAbout = (count ?? 0) > 0
    }
  }

  const now = new Date().toISOString()
  const row: Database['public']['Tables']['expo_survey_responses']['Insert'] = {
    visitor_id: input.visitorId,
    audience: input.audience,
    answer: input.answer,
    saw_about: sawAbout,
    is_test: meta.isTest,
    ip_hash: meta.ipHash,
    updated_at: now,
  }
  // The first source stays: a later visit without UTM does not erase where they came from.
  const hadSource = existing && (existing.utm_source || existing.utm_medium || existing.utm_campaign || existing.utm_content)
  if (!hadSource) {
    row.utm_source = input.utm.source
    row.utm_medium = input.utm.medium
    row.utm_campaign = input.utm.campaign
    row.utm_content = input.utm.content
  }
  if (!existing) row.landing_page = input.page

  if (input.interests !== undefined) row.interests = input.interests
  if (input.reasons !== undefined) row.reasons = input.reasons
  if (input.reasonOther !== undefined) row.reason_other = input.reasonOther
  if (input.field !== undefined) row.field = input.field
  if (input.wantsToShow !== undefined) row.wants_to_show = input.wantsToShow
  if (input.notes !== undefined) row.notes = input.notes

  const contactSent = input.phone !== undefined || input.email !== undefined
  if (contactSent) {
    row.contact_name = input.contactName ?? null
    row.business_name = input.businessName ?? null
    row.phone = input.phone ?? null
    row.email = input.email ?? null
    row.wants_updates = input.wantsUpdates === true
    if (input.consent) {
      row.consent_at = existing?.consent_at ?? now
      row.consent_version = CONSENT_VERSION
    } else {
      row.consent_at = null
      row.consent_version = null
    }
  }

  const { error } = await supabase.from('expo_survey_responses').upsert(row, { onConflict: 'visitor_id,audience' })
  if (error) {
    console.error('[expo-survey] save failed:', error.message)
    return { ok: false, error: 'לא הצלחנו לשמור כרגע. נסו שוב בעוד רגע.' }
  }

  const base = { visitorId: input.visitorId, audience: input.audience, page: input.page, utm: input.utm, isTest: meta.isTest, ipHash: meta.ipHash }
  if (!existing) await recordEvent({ ...base, event: 'expo_vote_submitted', answer: input.answer })
  else if (existing.answer !== input.answer) await recordEvent({ ...base, event: 'expo_vote_updated', answer: input.answer })
  if (contactSent) {
    await recordEvent({ ...base, event: 'expo_contact_submitted', answer: input.answer })
    if (input.consent) await recordEvent({ ...base, event: 'expo_contact_consent_given', detail: CONSENT_VERSION })
  }
  return { ok: true, updated: Boolean(existing) }
}

/* ------------------------------------------------------------------------ */
/* Admin                                                                     */
/* ------------------------------------------------------------------------ */

const RESPONSE_COLUMNS =
  'id, visitor_id, audience, answer, interests, reasons, reason_other, field, wants_to_show, contact_name, business_name, phone, email, notes, wants_updates, consent_at, consent_version, utm_source, utm_medium, utm_campaign, utm_content, landing_page, saw_about, status, admin_note, created_at, updated_at'

export interface SurveyData {
  ready: boolean
  responses: ResponseRow[]
  events: EventRow[]
  targets: Record<TargetKey, number>
}

/** Everything the admin screen needs, without the operator's own test visits. */
export async function loadSurveyData(): Promise<SurveyData> {
  const supabase = getSupabaseAdmin()
  const [responses, events, targets] = await Promise.all([
    supabase.from('expo_survey_responses').select(RESPONSE_COLUMNS).eq('is_test', false).order('updated_at', { ascending: false }).limit(5000),
    supabase.from('expo_survey_events').select('visitor_id, audience, event, detail, utm_source, utm_medium').eq('is_test', false).limit(100000),
    supabase.from('expo_survey_targets').select('key, target'),
  ])
  if (responses.error || events.error) {
    return { ready: false, responses: [], events: [], targets: { ...DEFAULT_TARGETS } }
  }
  const targetMap: Record<TargetKey, number> = { ...DEFAULT_TARGETS }
  for (const row of targets.data ?? []) if (isTargetKey(row.key)) targetMap[row.key] = row.target
  return {
    ready: true,
    responses: (responses.data ?? []) as unknown as ResponseRow[],
    events: (events.data ?? []) as unknown as EventRow[],
    targets: targetMap,
  }
}

export async function updateResponse(id: string, patch: { status?: SurveyStatus; adminNote?: string | null }): Promise<boolean> {
  const update: Database['public']['Tables']['expo_survey_responses']['Update'] = {}
  if (patch.status) update.status = patch.status
  if (patch.adminNote !== undefined) update.admin_note = patch.adminNote
  if (Object.keys(update).length === 0) return false
  // updated_at is left alone: it is when the visitor last answered.
  const { error } = await getSupabaseAdmin().from('expo_survey_responses').update(update).eq('id', id)
  return !error
}

export async function setTargets(values: Partial<Record<TargetKey, number>>): Promise<boolean> {
  const rows = TARGET_KEYS.filter((key) => values[key] !== undefined).map((key) => ({ key, target: values[key]!, updated_at: new Date().toISOString() }))
  if (rows.length === 0) return false
  const { error } = await getSupabaseAdmin().from('expo_survey_targets').upsert(rows, { onConflict: 'key' })
  return !error
}
