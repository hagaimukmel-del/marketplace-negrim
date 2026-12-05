import 'server-only'

import { after } from 'next/server'
import { getSupabaseAdmin } from './supabase-admin'
import { sendEmail } from './email'
import { outcomeOf, withinDedupeWindow } from './outbox-rules'
import { reportUndelivered, suppressedAmong, tellOperator } from './email-delivery'
import type { Database } from './database.types'

type OutboxRow = Database['public']['Tables']['email_outbox']['Row']

/**
 * The email outbox (communication plan, step 1).
 *
 * Every mail the site owes a carpenter or a supplier is first written to
 * `email_outbox`, then sent. Writing comes first so that nothing is lost when
 * the provider is slow or down: the row waits, and the next run picks it up.
 *
 * A mail is tried right after the request that queued it ends (after()), so
 * the person who placed the order never waits for the mail provider. Failed
 * tries are picked up again by every later run: the next queued mail, and the
 * scheduled run at /api/cron/outbox.
 *
 * On a database without the table (before migration 20261025120000 reaches
 * it) the mail is sent directly, the way it was before, so an order never
 * loses its email to a missing table.
 */

export interface QueuedEmail {
  /** Set by a caller that has to point at the row afterwards (a welcome message). */
  id?: string
  kind: string
  to: string
  subject: string
  html: string
  isTest?: boolean
  replyTo?: string | null
  notificationId?: string | null
  /** The mailing from /admin this mail is part of (admin_mailings). */
  mailingId?: string | null
  /** Fold into one mail with any other carrying this key within ten minutes. */
  dedupeKey?: string
}

/** How many rows one run sends; a run must finish well inside a function's time limit. */
const RUN_LIMIT = 20

/** Run the work after the response is sent, or right away outside a request (scripts, tests). */
function later(work: () => Promise<unknown>): void {
  const run = () => work().catch((err) => console.error('[outbox] run failed', err))
  try {
    after(run)
  } catch {
    void run()
  }
}

/**
 * Queue mails and start sending them once the current request is done.
 * Returns how many were queued (held-back duplicates are not counted).
 */
export async function queueEmails(emails: QueuedEmail[], { sendNow = true }: { sendNow?: boolean } = {}): Promise<number> {
  const wanted = emails.filter((email) => email.to)
  if (wanted.length === 0) return 0
  const supabase = getSupabaseAdmin()

  // An address that bounced for good, or marked us as spam, is not mailed again.
  const suppressed = await suppressedAmong(wanted.map((email) => email.to))
  const rows: Database['public']['Tables']['email_outbox']['Insert'][] = []
  for (const email of wanted) {
    if (email.dedupeKey) {
      const { data: last } = await supabase
        .from('email_outbox')
        .select('created_at')
        .eq('dedupe_key', email.dedupeKey)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (withinDedupeWindow(last?.created_at)) continue
    }
    rows.push({
      ...(email.id ? { id: email.id } : {}),
      ...(email.mailingId ? { mailing_id: email.mailingId } : {}),
      kind: email.kind,
      to_email: email.to,
      subject: email.subject,
      html: email.html,
      is_test: email.isTest ?? false,
      reply_to: email.replyTo ?? null,
      notification_id: email.notificationId ?? null,
      dedupe_key: email.dedupeKey ?? null,
      ...(suppressed.has(email.to.trim().toLowerCase())
        ? { status: 'bounced', last_error: 'הכתובת חזרה בעבר, לא נשלח שוב' }
        : {}),
    })
  }
  if (rows.length === 0) return 0

  const { data, error } = await supabase.from('email_outbox').insert(rows).select('id, status, notification_id')
  if (error || !data) {
    console.error('[outbox] queue failed, sending directly', error)
    for (const row of rows) {
      await sendEmail({ to: row.to_email, subject: row.subject, html: row.html, isTest: row.is_test, replyTo: row.reply_to })
    }
    return rows.length
  }

  // Not sent at all: the sender hears now, not after the retries.
  for (const row of data.filter((row) => row.status === 'bounced')) await reportUndelivered(row)

  const ids = data.filter((row) => row.status === 'pending').map((row) => row.id)
  // A mass mailing paces its own sending (lib/promo-carpenters.ts).
  if (ids.length === 0 || !sendNow) return rows.length
  // These first, then anything else that is due while we are at it.
  later(async () => {
    await processOutbox({ ids })
    await processOutbox()
  })
  return rows.length
}

/** Queue one mail. */
export async function queueEmail(email: QueuedEmail): Promise<boolean> {
  return (await queueEmails([email])) > 0
}

async function sendRow(row: OutboxRow): Promise<'sent' | 'pending' | 'failed' | 'skipped'> {
  const supabase = getSupabaseAdmin()
  const result = await sendEmail({
    to: row.to_email,
    subject: row.subject,
    html: row.html,
    isTest: row.is_test,
    replyTo: row.reply_to,
    idempotencyKey: `outbox-${row.id}`,
  })
  const outcome = outcomeOf(result, row.attempts)
  await supabase
    .from('email_outbox')
    .update({
      status: outcome.status,
      locked_at: null,
      ...(outcome.nextAttemptAt ? { next_attempt_at: outcome.nextAttemptAt.toISOString() } : {}),
      ...(result.sent ? { sent_at: new Date().toISOString(), provider_id: result.providerId ?? null, last_error: null } : {}),
      ...(!result.sent ? { last_error: (result.error ?? result.reason ?? 'unknown').slice(0, 500) } : {}),
    })
    .eq('id', row.id)
  if (outcome.status === 'failed') {
    // Given up on: the side that caused it and the operator are told, once.
    await reportUndelivered(row)
    await tellOperator(row, result.error ?? result.reason ?? 'unknown')
  }
  return outcome.status
}

/**
 * Send what is due: the given rows, or up to RUN_LIMIT of the oldest due rows.
 * Safe to run from several places at once; each row goes to one sender.
 */
export async function processOutbox({
  ids,
  limit = RUN_LIMIT,
  paceMs = 0,
}: {
  ids?: string[]
  limit?: number
  /** Wait between two sends, to stay under the provider's requests per second. */
  paceMs?: number
} = {}): Promise<{ claimed: number; sent: number; failed: number }> {
  const { data, error } = await getSupabaseAdmin().rpc('claim_email_outbox', {
    p_limit: ids ? ids.length : limit,
    ...(ids ? { p_ids: ids } : {}),
  })
  if (error || !data) {
    if (error) console.error('[outbox] claim failed', error)
    return { claimed: 0, sent: 0, failed: 0 }
  }
  let sent = 0
  let failed = 0
  for (const [index, row] of data.entries()) {
    if (paceMs > 0 && index > 0) await new Promise((resolve) => setTimeout(resolve, paceMs))
    const status = await sendRow(row)
    if (status === 'sent') sent += 1
    if (status === 'failed') failed += 1
  }
  return { claimed: data.length, sent, failed }
}

/**
 * Send what is queued, one at a time at the given pace, until the queue is
 * empty or the window is over. What is left is sent by the outbox's later
 * runs. For mailings that queue many rows with sendNow: false.
 */
export async function sendQueuedPaced(windowMs: number, paceMs: number): Promise<number> {
  const until = Date.now() + windowMs
  let sent = 0
  while (Date.now() < until) {
    const result = await processOutbox({ limit: 10, paceMs })
    sent += result.sent
    if (result.claimed === 0) break
    await new Promise((resolve) => setTimeout(resolve, paceMs))
  }
  return sent
}

let lastKick = 0
/** At most one opportunistic run per minute per server instance. */
const KICK_INTERVAL_MS = 60_000

/**
 * Pick up due retries while people use the site. The scheduled run is the
 * safety net; this is what makes a retry happen minutes, not hours, after it
 * is due. Called from the carpenter app's and the supplier console's frames.
 */
export function kickOutbox(): void {
  const now = Date.now()
  if (now - lastKick < KICK_INTERVAL_MS) return
  lastKick = now
  later(() => processOutbox())
}

/** How long a copy of a sent mail is kept (privacy notice, "תקופות שמירה"). */
export const OUTBOX_RETENTION_MONTHS = 12

/**
 * Remove mails older than OUTBOX_RETENTION_MONTHS that are done with: each row
 * holds the full mail, message text included, and nothing reads a year-old
 * one. Pending and in-flight rows are never touched. Run daily from the cron.
 */
export async function purgeOldOutbox(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now)
  cutoff.setUTCMonth(cutoff.getUTCMonth() - OUTBOX_RETENTION_MONTHS)
  const { count, error } = await getSupabaseAdmin()
    .from('email_outbox')
    .delete({ count: 'exact' })
    .lt('created_at', cutoff.toISOString())
    .not('status', 'in', '(pending,sending)')
  if (error) {
    console.error('[outbox] purge failed', error.message)
    return 0
  }
  return count ?? 0
}
