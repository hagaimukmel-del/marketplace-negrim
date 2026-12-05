import 'server-only'

import { randomUUID } from 'node:crypto'
import { getSupabaseAdmin } from './supabase-admin'
import { isTestName } from './email'
import { queueEmails, sendQueuedPaced, type QueuedEmail } from './outbox'
import { logAdminAction } from './admin-scope'
import { ADMIN_MAIL_REPLY_TO, type MailDraft } from './admin-mail-rules'
import { PROMO_SEND_PACE_MS } from './promo-carpenters-rules'
import { adminMessageHtml } from './emails/admin-message'
import {
  DEFAULT_WELCOME,
  fillWelcome,
  maySendAgain,
  welcomeStatusOf,
  type WelcomeSide,
  type WelcomeStatus,
  type WelcomeTemplate,
} from './welcome-rules'

/**
 * The welcome email, approved by the operator (owner, 2026-12-05). Rules and
 * texts are in lib/welcome-rules.ts; this file reads and writes the tables.
 *
 * Who is "waiting" is computed, not stored: every active carpentry with an
 * address and every approved supplier with an address that has no decided
 * welcome row. So a new signup shows up in /admin/welcome by itself, with
 * nothing to hook into the signup paths, and nobody who joined before the
 * feature is forgotten.
 *
 * Every mail goes through the outbox, whose status and opened_at are the
 * tracking. One welcome row per recipient (unique index), claimed before the
 * mail is queued, so a double click never welcomes anyone twice.
 */

const LIST_LIMIT = 2000
/** How long one request keeps sending before leaving the rest to the outbox's later runs. */
const SEND_WINDOW_MS = 240_000

export interface WelcomeRecipient {
  side: WelcomeSide
  id: string
  name: string
  greeting: string
  email: string
  joinedAt: string
  /** "self" for a carpentry that signed up on its own; null for suppliers. */
  source: string | null
  status: WelcomeStatus
  edited: MailDraft | null
  decidedAt: string | null
  openedAt: string | null
  error: string | null
  mayResend: boolean
}

export interface WelcomeBoard {
  /** False on a database without the welcome tables yet. */
  available: boolean
  templates: Record<WelcomeSide, WelcomeTemplate>
  /** Which templates the operator changed from the default. */
  customised: Record<WelcomeSide, boolean>
  recipients: WelcomeRecipient[]
}

type Person = Pick<WelcomeRecipient, 'side' | 'id' | 'name' | 'greeting' | 'email' | 'joinedAt' | 'source'>

function hasAddress(email: string | null): email is string {
  return Boolean(email && email.includes('@'))
}

async function loadPeople(): Promise<Person[]> {
  const supabase = getSupabaseAdmin()
  const [carpenters, suppliers] = await Promise.all([
    supabase
      .from('carpenters')
      .select('id, business_name, contact_name, email, created_at, source')
      .eq('is_active', true)
      .is('deleted_at', null)
      .not('email', 'is', null)
      .order('created_at', { ascending: false })
      .limit(LIST_LIMIT),
    supabase
      .from('suppliers')
      .select('id, company_name, contact_name, email, created_at, decided_at')
      .eq('status', 'approved')
      .not('email', 'is', null)
      .order('created_at', { ascending: false })
      .limit(LIST_LIMIT),
  ])
  if (carpenters.error) console.error('[welcome] carpenters', carpenters.error)
  if (suppliers.error) console.error('[welcome] suppliers', suppliers.error)

  const people: Person[] = []
  for (const row of carpenters.data ?? []) {
    if (!hasAddress(row.email)) continue
    people.push({
      side: 'carpenter',
      id: row.id,
      name: row.business_name,
      greeting: row.contact_name || row.business_name,
      email: row.email,
      joinedAt: row.created_at,
      source: row.source,
    })
  }
  for (const row of suppliers.data ?? []) {
    if (!hasAddress(row.email)) continue
    people.push({
      side: 'supplier',
      id: row.id,
      name: row.company_name,
      greeting: row.contact_name || row.company_name,
      email: row.email,
      // A supplier becomes someone to welcome when approved, not when it applied.
      joinedAt: row.decided_at ?? row.created_at ?? '',
      source: null,
    })
  }
  return people.sort((a, b) => b.joinedAt.localeCompare(a.joinedAt))
}

/** One person, read fresh before anything is sent to them. */
async function loadPerson(side: WelcomeSide, id: string): Promise<Person | null> {
  const supabase = getSupabaseAdmin()
  if (side === 'carpenter') {
    const { data } = await supabase
      .from('carpenters')
      .select('id, business_name, contact_name, email, created_at, source, is_active, deleted_at')
      .eq('id', id)
      .maybeSingle()
    if (!data || !data.is_active || data.deleted_at || !hasAddress(data.email)) return null
    return {
      side,
      id,
      name: data.business_name,
      greeting: data.contact_name || data.business_name,
      email: data.email,
      joinedAt: data.created_at,
      source: data.source,
    }
  }
  const { data } = await supabase
    .from('suppliers')
    .select('id, company_name, contact_name, email, created_at, decided_at, status')
    .eq('id', id)
    .maybeSingle()
  if (!data || data.status !== 'approved' || !hasAddress(data.email)) return null
  return {
    side,
    id,
    name: data.company_name,
    greeting: data.contact_name || data.company_name,
    email: data.email,
    joinedAt: data.decided_at ?? data.created_at ?? '',
    source: null,
  }
}

async function loadTemplates(): Promise<{ templates: Record<WelcomeSide, WelcomeTemplate>; customised: Record<WelcomeSide, boolean>; available: boolean }> {
  const templates = { ...DEFAULT_WELCOME }
  const customised = { carpenter: false, supplier: false }
  const { data, error } = await getSupabaseAdmin().from('welcome_templates').select('side, subject, body')
  if (error) return { templates, customised, available: false }
  for (const row of data ?? []) {
    if (row.side === 'carpenter' || row.side === 'supplier') {
      templates[row.side] = { subject: row.subject, body: row.body }
      customised[row.side] = true
    }
  }
  return { templates, customised, available: true }
}

type WelcomeRow = {
  id: string
  side: string
  carpenter_id: string | null
  supplier_id: string | null
  status: string
  subject: string | null
  body: string | null
  outbox_id: string | null
  decided_at: string | null
}

const ROW_COLUMNS = 'id, side, carpenter_id, supplier_id, status, subject, body, outbox_id, decided_at'

function keyOf(side: string, id: string | null): string {
  return `${side}:${id}`
}

function rowKey(row: WelcomeRow): string {
  return keyOf(row.side, row.side === 'carpenter' ? row.carpenter_id : row.supplier_id)
}

/** Everything /admin/welcome shows. */
export async function loadWelcomeBoard(): Promise<WelcomeBoard> {
  const { templates, customised, available } = await loadTemplates()
  if (!available) return { available, templates, customised, recipients: [] }

  const supabase = getSupabaseAdmin()
  const [people, rowsResult] = await Promise.all([
    loadPeople(),
    supabase.from('welcome_messages').select(ROW_COLUMNS).limit(LIST_LIMIT * 2),
  ])
  const rows = new Map((rowsResult.data ?? []).map((row) => [rowKey(row), row]))

  // The mails, in slices: a long list of ids does not fit in one URL.
  const outboxIds = [...rows.values()].map((row) => row.outbox_id).filter((id): id is string => Boolean(id))
  const mails = new Map<string, { status: string; opened_at: string | null; last_error: string | null }>()
  for (let i = 0; i < outboxIds.length; i += 150) {
    const { data } = await supabase
      .from('email_outbox')
      .select('id, status, opened_at, last_error')
      .in('id', outboxIds.slice(i, i + 150))
    for (const mail of data ?? []) mails.set(mail.id, mail)
  }

  const recipients = people.map((person): WelcomeRecipient => {
    const row = rows.get(keyOf(person.side, person.id)) ?? null
    const mail = row?.outbox_id ? (mails.get(row.outbox_id) ?? null) : null
    const status = welcomeStatusOf(row, mail)
    return {
      ...person,
      status,
      edited: row?.subject && row.body ? { subject: row.subject, body: row.body } : null,
      decidedAt: row?.decided_at ?? null,
      openedAt: mail?.opened_at ?? null,
      error: status === 'failed' || status === 'bounced' ? (mail?.last_error ?? null) : null,
      mayResend: maySendAgain(status),
    }
  })
  return { available, templates, customised, recipients }
}

/** How many are waiting, for the badge in the admin menu. Zero on a database without the tables. */
export async function pendingWelcomeCount(): Promise<number> {
  const { data: rows, error } = await getSupabaseAdmin().from('welcome_messages').select(ROW_COLUMNS).neq('status', 'pending').limit(LIST_LIMIT * 2)
  if (error) return 0
  const decided = new Set((rows ?? []).map(rowKey))
  const people = await loadPeople()
  return people.filter((person) => !decided.has(keyOf(person.side, person.id))).length
}

/** The subject and HTML this person would get. */
function render(person: Person, template: WelcomeTemplate): { subject: string; html: string } {
  const filled = fillWelcome(template, person.name)
  return {
    subject: filled.subject,
    html: adminMessageHtml({ greetingName: person.greeting, body: filled.body, replyTo: ADMIN_MAIL_REPLY_TO }),
  }
}

async function findRow(side: WelcomeSide, id: string): Promise<WelcomeRow | null> {
  const { data } = await getSupabaseAdmin()
    .from('welcome_messages')
    .select(ROW_COLUMNS)
    .eq(side === 'carpenter' ? 'carpenter_id' : 'supplier_id', id)
    .maybeSingle()
  return data
}

/** This person's row, created as "pending" when there is none yet. */
async function ensureRow(side: WelcomeSide, id: string): Promise<WelcomeRow | null> {
  const existing = await findRow(side, id)
  if (existing) return existing
  const { data, error } = await getSupabaseAdmin()
    .from('welcome_messages')
    .insert({ side, carpenter_id: side === 'carpenter' ? id : null, supplier_id: side === 'supplier' ? id : null })
    .select(ROW_COLUMNS)
    .single()
  // Somebody else created it a moment ago (unique index): read theirs.
  if (error?.code === '23505') return findRow(side, id)
  if (error) console.error('[welcome] row', error)
  return data ?? null
}

/** What this person would get now: their edited text, or the template. */
export async function previewWelcome(side: WelcomeSide, id: string, draft?: MailDraft | null): Promise<{ subject: string; html: string } | null> {
  const person = await loadPerson(side, id)
  if (!person) return null
  if (draft) return render(person, draft)
  const [{ templates }, row] = await Promise.all([loadTemplates(), findRow(side, id)])
  return render(person, row?.subject && row.body ? { subject: row.subject, body: row.body } : templates[side])
}

/** The template rendered for a sample business, for the template editor. */
export function previewTemplate(template: WelcomeTemplate): { subject: string; html: string } {
  return render(
    { side: 'carpenter', id: '', name: 'נגריית הדוגמה', greeting: 'ישראל', email: '', joinedAt: '', source: null },
    template
  )
}

export interface WelcomeTarget {
  side: WelcomeSide
  id: string
}

export interface SendWelcomeResult {
  queued: number
  sent: number
  /** People not sent to, with why. */
  refused: { id: string; reason: string }[]
}

/**
 * Approve and send the welcome to these people. A person already sent to is
 * refused, unless their mail failed or bounced and `again` is set.
 */
export async function sendWelcomes(targets: WelcomeTarget[], { again = false } = {}): Promise<SendWelcomeResult> {
  const supabase = getSupabaseAdmin()
  const { templates } = await loadTemplates()
  const refused: SendWelcomeResult['refused'] = []
  const emails: QueuedEmail[] = []
  const claimed: { targetId: string; rowId: string; outboxId: string; previous: { status: string; outbox_id: string | null; decided_at: string | null } }[] = []

  for (const target of targets) {
    const person = await loadPerson(target.side, target.id)
    if (!person) {
      refused.push({ id: target.id, reason: 'לא פעיל או בלי מייל' })
      continue
    }
    const row = await ensureRow(target.side, target.id)
    if (!row) {
      refused.push({ id: target.id, reason: 'לא הצלחתי לרשום' })
      continue
    }

    // Claim the row before anything is queued, so a second click finds it taken.
    const outboxId = randomUUID()
    const now = new Date().toISOString()
    let claim = supabase
      .from('welcome_messages')
      .update({ status: 'sent', decided_at: now, to_email: person.email, outbox_id: null })
      .eq('id', row.id)
    if (row.status === 'pending' || row.status === 'skipped') {
      claim = claim.eq('status', row.status)
    } else if (again && row.status === 'sent') {
      // Only a failed or bounced mail may be sent again, and only by one request.
      const { data: mail } = row.outbox_id
        ? await supabase.from('email_outbox').select('status, opened_at').eq('id', row.outbox_id).maybeSingle()
        : { data: null }
      if (!maySendAgain(welcomeStatusOf(row, mail))) {
        refused.push({ id: target.id, reason: 'כבר נשלח' })
        continue
      }
      claim = row.outbox_id ? claim.eq('outbox_id', row.outbox_id) : claim.is('outbox_id', null)
    } else {
      refused.push({ id: target.id, reason: 'כבר נשלח' })
      continue
    }
    const { data: won } = await claim.select('id')
    if (!won || won.length === 0) {
      refused.push({ id: target.id, reason: 'כבר נשלח' })
      continue
    }

    const { subject, html } = render(person, row.subject && row.body ? { subject: row.subject, body: row.body } : templates[target.side])
    emails.push({
      id: outboxId,
      kind: `welcome_${target.side}`,
      to: person.email,
      subject,
      html,
      replyTo: ADMIN_MAIL_REPLY_TO,
      isTest: isTestName(person.name),
    })
    claimed.push({ targetId: target.id, rowId: row.id, outboxId, previous: { status: row.status, outbox_id: row.outbox_id, decided_at: row.decided_at } })
  }

  if (emails.length === 0) return { queued: 0, sent: 0, refused }

  let queued = 0
  try {
    queued = await queueEmails(emails, { sendNow: false })
  } catch (err) {
    console.error('[welcome] queue failed', err)
  }
  if (queued === 0) {
    // Nothing went out: put every claimed row back the way it was.
    for (const entry of claimed) {
      await supabase.from('welcome_messages').update(entry.previous).eq('id', entry.rowId)
    }
    return { queued: 0, sent: 0, refused: [...refused, ...claimed.map((entry) => ({ id: entry.targetId, reason: 'השליחה נכשלה' }))] }
  }

  for (const entry of claimed) {
    const { error } = await supabase.from('welcome_messages').update({ outbox_id: entry.outboxId }).eq('id', entry.rowId)
    if (error) console.error('[welcome] link to outbox failed', error)
  }

  await logAdminAction({
    action: again ? 'welcome_resent' : 'welcome_sent',
    details: { count: claimed.length, targets: targets.slice(0, 50).map((target) => `${target.side}:${target.id}`) },
  })

  const sent = await sendQueuedPaced(SEND_WINDOW_MS, PROMO_SEND_PACE_MS)
  return { queued, sent, refused }
}

/** Decide not to welcome these people. Undone by sending to them later. */
export async function skipWelcomes(targets: WelcomeTarget[]): Promise<number> {
  const supabase = getSupabaseAdmin()
  let skipped = 0
  for (const target of targets) {
    const row = await ensureRow(target.side, target.id)
    if (!row || row.status !== 'pending') continue
    const { data } = await supabase
      .from('welcome_messages')
      .update({ status: 'skipped', decided_at: new Date().toISOString() })
      .eq('id', row.id)
      .eq('status', 'pending')
      .select('id')
    skipped += data?.length ?? 0
  }
  return skipped
}

/** Undo a skip: back to waiting. */
export async function unskipWelcome(target: WelcomeTarget): Promise<boolean> {
  const row = await findRow(target.side, target.id)
  if (!row || row.status !== 'skipped') return false
  const { data } = await getSupabaseAdmin()
    .from('welcome_messages')
    .update({ status: 'pending', decided_at: null })
    .eq('id', row.id)
    .eq('status', 'skipped')
    .select('id')
  return Boolean(data?.length)
}

/** This one person's own text, or null to go back to the template. Only before it is sent. */
export async function saveWelcomeEdit(target: WelcomeTarget, draft: MailDraft | null): Promise<boolean> {
  const row = await ensureRow(target.side, target.id)
  if (!row || row.status === 'sent') return false
  const { error } = await getSupabaseAdmin()
    .from('welcome_messages')
    .update({ subject: draft?.subject ?? null, body: draft?.body ?? null })
    .eq('id', row.id)
    .neq('status', 'sent')
  return !error
}

/** Save a side's template, or null to go back to the default text. */
export async function saveWelcomeTemplate(side: WelcomeSide, draft: MailDraft | null): Promise<boolean> {
  const supabase = getSupabaseAdmin()
  const { error } = draft
    ? await supabase
        .from('welcome_templates')
        .upsert({ side, subject: draft.subject, body: draft.body, updated_at: new Date().toISOString() }, { onConflict: 'side' })
    : await supabase.from('welcome_templates').delete().eq('side', side)
  if (!error) await logAdminAction({ action: 'welcome_template', targetId: side, details: { reset: !draft } })
  return !error
}
