import 'server-only'

import { createHash, randomUUID } from 'node:crypto'
import { getSupabaseAdmin } from './supabase-admin'
import { isTestName } from './email'
import { queueEmail, queueEmails, sendQueuedPaced, type QueuedEmail } from './outbox'
import { logAdminAction } from './admin-scope'
import { loadPromoRecipients, unsubscribeUrl } from './promo-carpenters'
import { PROMO_SEND_PACE_MS } from './promo-carpenters-rules'
import {
  ADMIN_MAIL_REPLY_TO,
  broadcastKey,
  isMailAudience,
  isMarketingMailing,
  isSurveyMailAudience,
  maySurveyRespondentBeMailed,
  surveyAnswerOf,
  type SurveyMailAudience,
  mailStatusLabel,
  mailSubject,
  mayMail,
  maySupplierBroadcast,
  tallyMailing,
  type MailingTally,
  type MailAudience,
  type MailDraft,
  type MailSide,
} from './admin-mail-rules'
import { adminMessageHtml } from './emails/admin-message'

/**
 * Hand-written mail from /admin (owner, 2026-11-09): one message to one
 * supplier or carpentry, or one message to all approved suppliers or to all
 * carpentries that agreed to offers by mail. The rules are in
 * lib/admin-mail-rules.ts.
 *
 * Every mail goes through the outbox (retries, bounced addresses skipped,
 * shown on /admin/communication) and every send is written to admin_actions.
 */

/**
 * How long one request keeps sending a mailing. Short, so the page can show
 * progress: it asks to continue (CONTINUE_WINDOW_MS at a time) while it is
 * open, and the outbox's own runs pick up whatever is left if it is closed.
 */
const FIRST_WINDOW_MS = 40_000
const CONTINUE_WINDOW_MS = 50_000

const SUPPLIER_LIMIT = 2000

export type SendOneResult = { ok: true; to: string } | { ok: false; error: string; status: number }

/** One message to one supplier or carpentry. */
export async function sendAdminMailToOne(side: MailSide, id: string, draft: MailDraft): Promise<SendOneResult> {
  const supabase = getSupabaseAdmin()
  let to: string | null = null
  let name = ''
  let greeting: string | null = null
  if (side === 'supplier') {
    const { data } = await supabase.from('suppliers').select('id, company_name, contact_name, email').eq('id', id).maybeSingle()
    if (!data) return { ok: false, error: 'הספק לא נמצא', status: 404 }
    to = data.email
    name = data.company_name
    greeting = data.contact_name || data.company_name
  } else {
    const { data } = await supabase.from('carpenters').select('id, business_name, contact_name, email, deleted_at').eq('id', id).maybeSingle()
    if (!data || data.deleted_at) return { ok: false, error: 'הנגרייה לא נמצאה', status: 404 }
    to = data.email
    name = data.business_name
    greeting = data.contact_name || data.business_name
  }
  if (!to || !to.includes('@')) return { ok: false, error: 'אין כתובת מייל רשומה', status: 400 }

  const queued = await queueEmail({
    kind: 'admin_message',
    to,
    subject: draft.subject,
    html: adminMessageHtml({ greetingName: greeting, body: draft.body, replyTo: ADMIN_MAIL_REPLY_TO }),
    replyTo: ADMIN_MAIL_REPLY_TO,
    isTest: isTestName(name),
  })
  if (!queued) return { ok: false, error: 'המייל לא נכנס לתור השליחה', status: 500 }

  await logAdminAction({
    action: 'email_sent',
    supplierId: side === 'supplier' ? id : null,
    targetId: side === 'carpenter' ? id : null,
    details: { side, to, subject: draft.subject },
  })
  return { ok: true, to }
}

interface Recipient {
  id: string
  name: string
  email: string
  greeting: string | null
}

async function loadSuppliers(): Promise<Recipient[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('suppliers')
    .select('id, company_name, contact_name, email, status')
    .eq('status', 'approved')
    .not('email', 'is', null)
    .limit(SUPPLIER_LIMIT)
  if (error) {
    console.error('[admin-mail] suppliers', error)
    return []
  }
  return (data ?? [])
    .filter(maySupplierBroadcast)
    .map((row) => ({ id: row.id, name: row.company_name, email: row.email, greeting: row.contact_name || row.company_name }))
}

async function loadCarpenters(): Promise<Recipient[]> {
  // The same list "מוצר השבוע" goes to: agreed to offers, active, address verified.
  const rows = await loadPromoRecipients()
  return rows.map((row) => ({ id: row.id, name: row.business_name, email: row.email, greeting: null }))
}

/** Every active carpentry with an address, for a service message (never advertising). */
async function loadAllCarpenters(): Promise<Recipient[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('carpenters')
    .select('id, business_name, contact_name, email')
    .eq('is_active', true)
    .is('deleted_at', null)
    .not('email', 'is', null)
    .limit(SUPPLIER_LIMIT)
  if (error) {
    console.error('[admin-mail] all carpenters', error)
    return []
  }
  return (data ?? [])
    .filter((row): row is typeof row & { email: string } => Boolean(row.email && row.email.includes('@')))
    .map((row) => ({ id: row.id, name: row.business_name, email: row.email, greeting: row.contact_name || row.business_name }))
}

/**
 * The exhibition survey's suppliers who gave this answer, ticked consent and
 * left an email; one mail per address even if it voted twice.
 */
async function loadSurveyGroup(audience: SurveyMailAudience): Promise<Recipient[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('expo_survey_responses')
    .select('id, audience, answer, is_test, consent_at, email, contact_name, business_name')
    .eq('audience', 'supplier')
    .eq('answer', surveyAnswerOf(audience))
    .eq('is_test', false)
    .not('consent_at', 'is', null)
    .not('email', 'is', null)
    .limit(SUPPLIER_LIMIT)
  if (error) {
    console.error('[admin-mail] survey group', error)
    return []
  }
  const seen = new Set<string>()
  const recipients: Recipient[] = []
  for (const row of data ?? []) {
    if (!maySurveyRespondentBeMailed(row)) continue
    const email = row.email!.trim().toLowerCase()
    if (seen.has(email)) continue
    seen.add(email)
    recipients.push({ id: row.id, name: row.business_name ?? '', email, greeting: row.contact_name || row.business_name })
  }
  return recipients
}

/** Who a mailing to this audience reaches now. */
export async function loadAudience(audience: MailAudience): Promise<Recipient[]> {
  if (isSurveyMailAudience(audience)) return loadSurveyGroup(audience)
  if (audience === 'suppliers') return loadSuppliers()
  if (audience === 'carpenters_all') return loadAllCarpenters()
  return loadCarpenters()
}

function mailingHtml(audience: MailAudience, draft: MailDraft, marketing: boolean, greeting: string | null, unsubscribe: string | null): string {
  return adminMessageHtml({
    greetingName: greeting,
    body: draft.body,
    replyTo: ADMIN_MAIL_REPLY_TO,
    marketing: marketing ? { unsubscribeUrl: audience === 'carpenters' ? unsubscribe : null } : null,
  })
}

/** What a recipient of this mailing would see, for the preview before sending. */
export function previewAdminMailing(audience: MailAudience, draft: MailDraft, markedMarketing: boolean): { subject: string; html: string } {
  const marketing = isMarketingMailing(audience, markedMarketing)
  return {
    subject: mailSubject(draft.subject, marketing),
    // A sample name; the real mail greets each one by theirs. The refusal link is a stand-in.
    html: mailingHtml(audience, draft, marketing, audience === 'carpenters' ? null : 'ישראל ישראלי', '#'),
  }
}

/** The mailing as one recipient would get it, to the company's own inbox only. */
export async function sendAdminMailingTest(audience: MailAudience, draft: MailDraft, markedMarketing: boolean): Promise<boolean> {
  const preview = previewAdminMailing(audience, draft, markedMarketing)
  return queueEmail({
    kind: 'admin_mailing_test',
    to: ADMIN_MAIL_REPLY_TO,
    subject: `[בדיקה] ${preview.subject}`.slice(0, 200),
    html: preview.html,
  })
}

export type BroadcastResult =
  | { ok: true; queued: number; sent: number; mailingId: string | null; waiting: number }
  | { ok: false; error: string; status: number }

/**
 * One message to every approved supplier, to every carpentry that agreed to
 * offers, or a service message to every active carpentry. Sends for a short
 * while inside the request; the page then asks to continue (continueMailing)
 * while it is open, and the outbox's own runs pick up whatever is left.
 */
export async function sendAdminMailing(
  audience: MailAudience,
  draft: MailDraft,
  markedMarketing: boolean,
  serviceConfirmed: boolean,
  now = new Date()
): Promise<BroadcastResult> {
  if (!mayMail(audience, serviceConfirmed)) {
    return { ok: false, error: 'צריך לאשר שזו הודעת שירות בלי פרסומת', status: 400 }
  }
  const marketing = isMarketingMailing(audience, markedMarketing)
  const secret = process.env.ADMIN_SECRET
  if (audience === 'carpenters' && (!secret || secret.length < 16)) {
    return { ok: false, error: 'ADMIN_SECRET חסר, אי אפשר לבנות קישור הסרה', status: 500 }
  }
  const recipients = await loadAudience(audience)
  if (recipients.length === 0) return { ok: false, error: 'אין נמענים', status: 400 }

  const key = broadcastKey(audience, draft, now, (text) => createHash('sha256').update(text).digest('hex').slice(0, 16))
  const supabase = getSupabaseAdmin()
  const { data: claimed, error } = await supabase
    .from('reminder_log')
    .upsert([{ key }], { onConflict: 'key', ignoreDuplicates: true })
    .select('key')
  if (error) {
    console.error('[admin-mail] claim failed', error)
    return { ok: false, error: 'לא הצלחתי לרשום את ההפצה. נסה שוב.', status: 500 }
  }
  if (!claimed || claimed.length === 0) return { ok: false, error: 'ההודעה הזאת כבר נשלחה היום לאותה רשימה', status: 409 }

  const subject = mailSubject(draft.subject, marketing)

  // The mailing's own row, for the history. Without the table (before its
  // migration) the mailing still goes out, just without a history entry.
  const mailingId = randomUUID()
  const { error: mailingError } = await supabase
    .from('admin_mailings')
    .insert({ id: mailingId, audience, subject, body: draft.body, marketing, recipients: recipients.length })
  const tracked = !mailingError
  if (mailingError) console.error('[admin-mail] mailing row', mailingError)

  const emails: QueuedEmail[] = recipients.map((recipient) => ({
    kind: `admin_mailing_${audience}`,
    to: recipient.email,
    subject,
    html: mailingHtml(audience, draft, marketing, recipient.greeting, audience === 'carpenters' && secret ? unsubscribeUrl(recipient.id, secret) : null),
    replyTo: ADMIN_MAIL_REPLY_TO,
    isTest: isTestName(recipient.name),
    mailingId: tracked ? mailingId : null,
  }))

  let queued = 0
  try {
    queued = await queueEmails(emails, { sendNow: false })
  } catch (err) {
    console.error('[admin-mail] queue failed', err)
    await supabase.from('reminder_log').delete().eq('key', key)
    if (tracked) await supabase.from('admin_mailings').delete().eq('id', mailingId)
    return { ok: false, error: 'השליחה נכשלה', status: 500 }
  }

  await logAdminAction({
    action: 'email_mailing',
    targetId: audience,
    details: { audience, subject, marketing, recipients: recipients.length, queued, mailingId: tracked ? mailingId : null },
  })

  const sent = await sendQueuedPaced(FIRST_WINDOW_MS, PROMO_SEND_PACE_MS)
  return { ok: true, queued, sent, mailingId: tracked ? mailingId : null, waiting: tracked ? await waitingIn(mailingId) : 0 }
}

/** Mails of this mailing the provider has not taken yet. */
async function waitingIn(mailingId: string): Promise<number> {
  const { count } = await getSupabaseAdmin()
    .from('email_outbox')
    .select('id', { count: 'exact', head: true })
    .eq('mailing_id', mailingId)
    .in('status', ['pending', 'sending'])
  return count ?? 0
}

/** One more stretch of sending while the page is open. */
export async function continueMailing(mailingId: string): Promise<{ sent: number; waiting: number }> {
  const sent = await sendQueuedPaced(CONTINUE_WINDOW_MS, PROMO_SEND_PACE_MS)
  return { sent, waiting: await waitingIn(mailingId) }
}

export interface MailingSummary {
  id: string
  audience: MailAudience
  subject: string
  marketing: boolean
  recipients: number
  createdAt: string
  tally: MailingTally
}

/** The latest mailings with how each one went. Empty on a database without the table. */
export async function loadMailingHistory(limit = 20): Promise<MailingSummary[]> {
  const supabase = getSupabaseAdmin()
  const { data: mailings, error } = await supabase
    .from('admin_mailings')
    .select('id, audience, subject, marketing, recipients, created_at')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error || !mailings || mailings.length === 0) return []
  const { data: rows } = await supabase
    .from('email_outbox')
    .select('mailing_id, status, opened_at')
    .in('mailing_id', mailings.map((mailing) => mailing.id))
    .limit(20_000)
  const byMailing = new Map<string, { status: string; opened_at: string | null }[]>()
  for (const row of rows ?? []) {
    if (!row.mailing_id) continue
    const list = byMailing.get(row.mailing_id) ?? []
    list.push(row)
    byMailing.set(row.mailing_id, list)
  }
  return mailings
    .filter((mailing): mailing is typeof mailing & { audience: MailAudience } => isMailAudience(mailing.audience))
    .map((mailing) => ({
      id: mailing.id,
      audience: mailing.audience,
      subject: mailing.subject,
      marketing: mailing.marketing,
      recipients: mailing.recipients,
      createdAt: mailing.created_at,
      tally: tallyMailing(byMailing.get(mailing.id) ?? []),
    }))
}

export interface MailingRecipientRow {
  email: string
  status: string
  label: string
  sentAt: string | null
  openedAt: string | null
  error: string | null
}

/** Who one mailing went to, and what happened to each mail. */
export async function loadMailingRecipients(mailingId: string): Promise<MailingRecipientRow[]> {
  const { data } = await getSupabaseAdmin()
    .from('email_outbox')
    .select('to_email, status, sent_at, opened_at, last_error')
    .eq('mailing_id', mailingId)
    .order('to_email')
    .limit(5000)
  return (data ?? []).map((row) => ({
    email: row.to_email,
    status: row.status,
    label: mailStatusLabel(row.status, row.opened_at),
    sentAt: row.sent_at,
    openedAt: row.opened_at,
    error: row.status === 'failed' || row.status === 'bounced' ? row.last_error : null,
  }))
}

/**
 * Try the mails of one mailing that failed once more: they go back to the
 * queue as new. Bounced ones stay: the address does not exist or refused us.
 */
export async function retryMailingFailures(mailingId: string): Promise<{ retried: number; sent: number; waiting: number }> {
  const { data } = await getSupabaseAdmin()
    .from('email_outbox')
    .update({ status: 'pending', attempts: 0, next_attempt_at: new Date().toISOString(), last_error: null, locked_at: null })
    .eq('mailing_id', mailingId)
    .eq('status', 'failed')
    .select('id')
  const retried = data?.length ?? 0
  if (retried === 0) return { retried, sent: 0, waiting: await waitingIn(mailingId) }
  await logAdminAction({ action: 'email_mailing_retry', targetId: mailingId, details: { retried } })
  const { sent, waiting } = await continueMailing(mailingId)
  return { retried, sent, waiting }
}
