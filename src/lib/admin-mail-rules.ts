/**
 * Mail the operator writes by hand from /admin (owner, 2026-11-09), as rules.
 *
 * Two kinds:
 * - One message to one supplier or one carpentry. Operational, one to one, so
 *   no consent is needed.
 * - One message to every approved supplier, to every carpentry that agreed to
 *   offers by mail, or (owner, 2026-12-05) a service message to every active
 *   carpentry. Israeli law (חוק התקשורת, סעיף 30א) forbids advertising
 *   mail without prior consent and asks for "פרסומת" at the start of the
 *   subject and a way to refuse. So a mailing to carpentries only ever reaches
 *   those that agreed, and always carries both. A mailing to suppliers is
 *   operational by default; the operator marks it as advertising when it is.
 *   The service message to every carpentry is never advertising: it is for
 *   changes to the terms, an outage, something every user must know. The
 *   operator confirms that before it goes out.
 *
 * The mail leaves from the site's verified sender (EMAIL_FROM) and every reply
 * goes to the company's main address. A Gmail address cannot be a sender
 * through the mail provider: Gmail's own DMARC policy makes such mail bounce
 * or land in spam.
 *
 * No database and no server imports, so the rules are tested on their own.
 */

/** Where every reply to a hand-written mail goes (owner, 2026-10-22). */
export const ADMIN_MAIL_REPLY_TO = 'nagarim.b2b@gmail.com'

export const SUBJECT_MAX = 150
export const BODY_MAX = 5000

export type MailSide = 'supplier' | 'carpenter'

/**
 * The exhibition survey's supplier respondents, by their answer (owner,
 * 2026-12-17): one general message per group from /admin/expo-survey. Only
 * those who ticked consent and left an email are mailed. Their consent was to
 * be contacted about the exhibition only (lib/expo-survey.ts), so such a
 * mailing is never advertising.
 */
export type SurveyMailAudience = 'expo_survey_yes' | 'expo_survey_maybe' | 'expo_survey_no'
export type MailAudience = 'suppliers' | 'carpenters' | 'carpenters_all' | SurveyMailAudience

/** The lists on /admin/communication. The survey groups live on /admin/expo-survey. */
export const MAIL_AUDIENCES: MailAudience[] = ['suppliers', 'carpenters', 'carpenters_all']
export const SURVEY_MAIL_AUDIENCES: SurveyMailAudience[] = ['expo_survey_yes', 'expo_survey_maybe', 'expo_survey_no']

export function isMailAudience(value: unknown): value is MailAudience {
  return MAIL_AUDIENCES.includes(value as MailAudience) || isSurveyMailAudience(value)
}

export function isSurveyMailAudience(value: unknown): value is SurveyMailAudience {
  return SURVEY_MAIL_AUDIENCES.includes(value as SurveyMailAudience)
}

/** The survey answer a group is made of. */
export function surveyAnswerOf(audience: SurveyMailAudience): 'yes' | 'maybe' | 'no' {
  return audience === 'expo_survey_yes' ? 'yes' : audience === 'expo_survey_maybe' ? 'maybe' : 'no'
}

/**
 * Whether one survey response may get the group's message: a supplier's real
 * answer (not the operator's test), with the consent box ticked and an email.
 */
export function maySurveyRespondentBeMailed(row: {
  audience: string
  is_test: boolean
  consent_at: string | null
  email: string | null
}): boolean {
  return row.audience === 'supplier' && !row.is_test && Boolean(row.consent_at) && Boolean(row.email && row.email.includes('@'))
}

export interface MailDraft {
  subject: string
  body: string
}

/** The draft, trimmed, or what is wrong with it in Hebrew. */
export function checkDraft(input: { subject?: unknown; body?: unknown }): { ok: true; draft: MailDraft } | { ok: false; error: string } {
  const subject = typeof input.subject === 'string' ? input.subject.replace(/\s+/g, ' ').trim() : ''
  const body = typeof input.body === 'string' ? input.body.replace(/\r\n/g, '\n').trim() : ''
  if (!subject) return { ok: false, error: 'חסר נושא' }
  if (subject.length > SUBJECT_MAX) return { ok: false, error: `הנושא ארוך מדי (עד ${SUBJECT_MAX} תווים)` }
  if (!body) return { ok: false, error: 'חסר תוכן' }
  if (body.length > BODY_MAX) return { ok: false, error: `התוכן ארוך מדי (עד ${BODY_MAX} תווים)` }
  return { ok: true, draft: { subject, body } }
}

const MARKETING_PREFIX = 'פרסומת:'

/** The subject as sent: "פרסומת:" first on advertising, never twice. */
export function mailSubject(subject: string, marketing: boolean): string {
  const bare = subject.startsWith(MARKETING_PREFIX) ? subject.slice(MARKETING_PREFIX.length).trim() : subject
  return marketing ? `${MARKETING_PREFIX} ${bare}` : subject
}

/**
 * A mailing to the consenting carpentries is always advertising as far as the
 * law goes. A service message to every carpentry never is: it may not carry
 * an offer at all. Suppliers: as the operator marks it.
 */
export function isMarketingMailing(audience: MailAudience, markedMarketing: boolean): boolean {
  if (audience === 'carpenters') return true
  if (audience === 'carpenters_all') return false
  if (isSurveyMailAudience(audience)) return false
  return markedMarketing
}

/** Whether this mailing may go out: a service message to everyone needs the operator's word that it is one. */
export function mayMail(audience: MailAudience, serviceConfirmed: boolean): boolean {
  return audience !== 'carpenters_all' || serviceConfirmed
}

/** Words that usually mean an offer, to warn before a service message goes to everyone. */
const OFFER_WORDS = ['מבצע', 'הנחה', 'קופון', 'הטבה', 'מחיר מיוחד']

export function offerWordsIn(text: string): string[] {
  return OFFER_WORDS.filter((word) => text.includes(word))
}

/** One mailing's mails, counted by what the operator cares about. */
export interface MailingTally {
  total: number
  /** Not yet taken by the provider: waiting, sending, or waiting to retry. */
  waiting: number
  sent: number
  delivered: number
  opened: number
  bounced: number
  failed: number
}

export function tallyMailing(rows: { status: string; opened_at: string | null }[]): MailingTally {
  const tally: MailingTally = { total: rows.length, waiting: 0, sent: 0, delivered: 0, opened: 0, bounced: 0, failed: 0 }
  for (const row of rows) {
    if (row.status === 'pending' || row.status === 'sending') tally.waiting += 1
    else if (row.status === 'bounced') tally.bounced += 1
    else if (row.status === 'failed' || row.status === 'skipped') tally.failed += 1
    else if (row.status === 'delivered') tally.delivered += 1
    else if (row.status === 'sent') tally.sent += 1
    // Opened is counted on top of delivered or sent, never on a bounce.
    if (row.opened_at && row.status !== 'bounced') tally.opened += 1
  }
  return tally
}

/** The label for one mail's status in the recipient list. */
export function mailStatusLabel(status: string, openedAt: string | null): string {
  if (status === 'bounced') return 'חזר'
  if (status === 'failed' || status === 'skipped') return 'נכשל'
  if (status === 'pending' || status === 'sending') return 'ממתין'
  if (openedAt) return 'נפתח (בערך)'
  if (status === 'delivered') return 'נמסר'
  return 'נשלח'
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Plain text to HTML: escaped, blank lines make paragraphs, single newlines stay. */
export function bodyToHtml(body: string): string {
  return body
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => `<p style="margin:0 0 12px">${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`)
    .join('')
}

/**
 * The key a mailing is claimed under in reminder_log: the same audience,
 * subject and body go out once a day, so a double click or a retried request
 * never mails everyone twice.
 */
export function broadcastKey(audience: MailAudience, draft: MailDraft, now: Date, hash: (text: string) => string): string {
  const day = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' })
  return `admin-mail:${audience}:${day}:${hash(`${draft.subject}\n${draft.body}`)}`
}

/** Whether an approved supplier can be mailed: approved and with an address. */
export function maySupplierBroadcast(row: { status: string; email: string | null }): row is { status: string; email: string } {
  return row.status === 'approved' && Boolean(row.email && row.email.includes('@'))
}
