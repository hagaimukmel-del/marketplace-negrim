import { NextRequest, NextResponse } from 'next/server'
import { isAdmin } from '@/lib/admin-auth'
import { checkDraft, isMailAudience, type MailSide } from '@/lib/admin-mail-rules'
import {
  continueMailing,
  loadAudience,
  loadMailingRecipients,
  previewAdminMailing,
  retryMailingFailures,
  sendAdminMailToOne,
  sendAdminMailing,
  sendAdminMailingTest,
} from '@/lib/admin-mail'

/** A mailing sends at the provider's pace inside the request. */
export const maxDuration = 300

const UUID = /^[0-9a-f-]{36}$/i

function isSide(value: unknown): value is MailSide {
  return value === 'supplier' || value === 'carpenter'
}

/**
 * ?audience=: how many a mailing to this audience would reach, for the confirmation step.
 * ?mailing=<id>: who one mailing went to and what happened to each mail.
 */
export async function GET(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const mailing = request.nextUrl.searchParams.get('mailing')
  if (mailing) {
    if (!UUID.test(mailing)) return NextResponse.json({ error: 'הפצה לא מוכרת' }, { status: 400 })
    return NextResponse.json({ recipients: await loadMailingRecipients(mailing) })
  }
  const audience = request.nextUrl.searchParams.get('audience')
  if (!isMailAudience(audience)) return NextResponse.json({ error: 'רשימה לא מוכרת' }, { status: 400 })
  const recipients = await loadAudience(audience)
  return NextResponse.json({ count: recipients.length })
}

/**
 * Send a hand-written mail.
 * { to: { side, id }, subject, body }: one supplier or carpentry.
 * { audience, subject, body, marketing, serviceConfirmed }: a mailing to a whole list.
 * { action: 'preview' | 'test', audience, subject, body, marketing }: see it, or get it in the company's inbox.
 * { action: 'continue' | 'retry', mailing }: keep sending a mailing, or try its failed mails again.
 */
export async function POST(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const input = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!input) return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })

  if (input.action === 'continue' || input.action === 'retry') {
    if (typeof input.mailing !== 'string' || !UUID.test(input.mailing)) {
      return NextResponse.json({ error: 'הפצה לא מוכרת' }, { status: 400 })
    }
    const result = input.action === 'continue' ? await continueMailing(input.mailing) : await retryMailingFailures(input.mailing)
    return NextResponse.json({ ok: true, ...result })
  }

  const checked = checkDraft(input)
  if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 })

  const to = input.to as { side?: unknown; id?: unknown } | undefined
  if (to) {
    if (!isSide(to.side) || typeof to.id !== 'string' || !UUID.test(to.id)) {
      return NextResponse.json({ error: 'נמען לא תקין' }, { status: 400 })
    }
    const result = await sendAdminMailToOne(to.side, to.id, checked.draft)
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
    return NextResponse.json({ ok: true, to: result.to })
  }

  if (!isMailAudience(input.audience)) return NextResponse.json({ error: 'רשימה לא מוכרת' }, { status: 400 })

  if (input.action === 'preview') {
    return NextResponse.json(previewAdminMailing(input.audience, checked.draft, input.marketing === true))
  }
  if (input.action === 'test') {
    const queued = await sendAdminMailingTest(input.audience, checked.draft, input.marketing === true)
    if (!queued) return NextResponse.json({ error: 'מייל הבדיקה לא נכנס לתור' }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  const result = await sendAdminMailing(input.audience, checked.draft, input.marketing === true, input.serviceConfirmed === true)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json(result)
}
