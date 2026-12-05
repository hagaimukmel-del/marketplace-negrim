/**
 * The welcome email the operator approves in /admin/welcome (owner,
 * 2026-12-05), as rules: the default text, filling it for one recipient, and
 * what to show as that recipient's status.
 *
 * Not the technical mail a carpentry gets at signup (confirm the address, the
 * personal link), which still goes out at once without approval. This one is
 * informational: it explains the service and offers nothing for sale, so under
 * חוק התקשורת סעיף 30א it is a service message, not advertising, and needs no
 * prior consent. Keep it that way: an offer or a discount in this text makes it
 * advertising, which would need "פרסומת:" in the subject, a way to refuse, and
 * consent from every carpentry.
 *
 * No database and no server imports, so the rules are tested on their own.
 */

export type WelcomeSide = 'carpenter' | 'supplier'

export interface WelcomeTemplate {
  subject: string
  body: string
}

/** The placeholder for the business name in a template. */
export const BUSINESS_PLACEHOLDER = '{עסק}'

export const DEFAULT_WELCOME: Record<WelcomeSide, WelcomeTemplate> = {
  carpenter: {
    subject: 'ברוכים הבאים לשוק הנגרים',
    body: [
      `שמחים ש-${BUSINESS_PLACEHOLDER} הצטרפה לשוק הנגרים.`,
      'כאן מזמינים ישירות מהספקים: מוצאים מוצר בחיפוש, רואים את מחיר הספק לפני מע"מ, ושולחים הזמנת רכש. הספק מאשר, מספק ומוציא לכם חשבונית.',
      'יש גם את המציאון, להעברת עודפי חומר וציוד בין נגריות, ואת לוח "נגרים עובדים ביחד".',
      'שאלה, בקשה או מוצר שחסר לכם? פשוט עונים למייל הזה.',
    ].join('\n\n'),
  },
  supplier: {
    subject: 'ברוכים הבאים לשוק הנגרים',
    body: [
      `שמחים ש-${BUSINESS_PLACEHOLDER} הצטרפה לשוק הנגרים.`,
      'מעכשיו נגריות יכולות למצוא את המוצרים שלכם ולשלוח אליכם הזמנות רכש. כל הזמנה מגיעה אליכם במייל עם קישור לאישור. אתם מאשרים, מספקים ומוציאים את החשבונית ישירות לנגרייה.',
      'מוצר עם מחיר, תמונה ומסמך טכני נמצא יותר בחיפוש. את כל אלה מעלים בקונסולת הספק, מהקישור שקיבלתם במייל האישור.',
      'שאלה או עזרה בהעלאת מחירון? פשוט עונים למייל הזה.',
    ].join('\n\n'),
  },
}

/** The template with this recipient's business name in place. */
export function fillWelcome(template: WelcomeTemplate, businessName: string): WelcomeTemplate {
  const fill = (text: string) => text.split(BUSINESS_PLACEHOLDER).join(businessName)
  return { subject: fill(template.subject), body: fill(template.body) }
}

/** What the operator sees for one recipient. */
export type WelcomeStatus =
  | 'waiting' // not decided yet
  | 'queued' // approved, waiting in the outbox
  | 'sent' // the provider took it
  | 'delivered' // the provider reported it arrived
  | 'opened' // reported opened (approximate)
  | 'bounced' // came back, or the address is blocked
  | 'failed' // could not be sent
  | 'skipped' // the operator chose not to send

export const WELCOME_STATUS_LABEL: Record<WelcomeStatus, string> = {
  waiting: 'ממתין לאישור',
  queued: 'בתור לשליחה',
  sent: 'נשלח',
  delivered: 'נמסר',
  opened: 'נפתח (בערך)',
  bounced: 'חזר',
  failed: 'נכשל',
  skipped: 'דולג',
}

/** One recipient's status, from their welcome row and the mail it points at. */
export function welcomeStatusOf(
  row: { status: string } | null,
  mail: { status: string; opened_at: string | null } | null
): WelcomeStatus {
  if (!row || row.status === 'pending') return 'waiting'
  if (row.status === 'skipped') return 'skipped'
  // Approved, but the mail row is gone (or was never written): treat as failed so it can be sent again.
  if (!mail) return 'failed'
  if (mail.status === 'bounced') return 'bounced'
  if (mail.status === 'failed' || mail.status === 'skipped') return 'failed'
  if (mail.opened_at) return 'opened'
  if (mail.status === 'delivered') return 'delivered'
  if (mail.status === 'sent') return 'sent'
  return 'queued'
}

/** Whether "send again" makes sense for this status. */
export function maySendAgain(status: WelcomeStatus): boolean {
  return status === 'failed' || status === 'bounced'
}
