import { NextRequest, NextResponse } from 'next/server'
import { isAdmin } from '@/lib/admin-auth'
import { checkDraft } from '@/lib/admin-mail-rules'
import type { WelcomeSide } from '@/lib/welcome-rules'
import {
  previewTemplate,
  previewWelcome,
  saveWelcomeEdit,
  saveWelcomeTemplate,
  sendWelcomes,
  skipWelcomes,
  unskipWelcome,
  type WelcomeTarget,
} from '@/lib/welcome'

/** "Send all" sends at the provider's pace inside the request. */
export const maxDuration = 300

const UUID = /^[0-9a-f-]{36}$/i
const MAX_TARGETS = 1000

function isSide(value: unknown): value is WelcomeSide {
  return value === 'carpenter' || value === 'supplier'
}

function isTarget(value: unknown): value is WelcomeTarget {
  const target = value as { side?: unknown; id?: unknown } | null
  return Boolean(target && isSide(target.side) && typeof target.id === 'string' && UUID.test(target.id))
}

function targetsOf(input: Record<string, unknown>): WelcomeTarget[] | null {
  const list = input.targets
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_TARGETS) return null
  return list.every(isTarget) ? list : null
}

/**
 * The welcome email (/admin/welcome). One POST, by action:
 * - send { targets, again? }: approve and send; again re-sends a failed or bounced one
 * - skip { targets } / unskip { target }
 * - edit { target, subject, body } or { target, reset: true }: one person's own text
 * - template { side, subject, body } or { side, reset: true }
 * - preview { target, subject?, body? } or { side, subject, body } for the template
 */
export async function POST(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const input = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!input) return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })

  switch (input.action) {
    case 'send': {
      const targets = targetsOf(input)
      if (!targets) return NextResponse.json({ error: 'נמענים לא תקינים' }, { status: 400 })
      const result = await sendWelcomes(targets, { again: input.again === true })
      return NextResponse.json({ ok: true, ...result })
    }

    case 'skip': {
      const targets = targetsOf(input)
      if (!targets) return NextResponse.json({ error: 'נמענים לא תקינים' }, { status: 400 })
      return NextResponse.json({ ok: true, skipped: await skipWelcomes(targets) })
    }

    case 'unskip': {
      if (!isTarget(input.target)) return NextResponse.json({ error: 'נמען לא תקין' }, { status: 400 })
      return NextResponse.json({ ok: await unskipWelcome(input.target) })
    }

    case 'edit': {
      if (!isTarget(input.target)) return NextResponse.json({ error: 'נמען לא תקין' }, { status: 400 })
      let draft = null
      if (input.reset !== true) {
        const checked = checkDraft(input)
        if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 })
        draft = checked.draft
      }
      const ok = await saveWelcomeEdit(input.target, draft)
      if (!ok) return NextResponse.json({ error: 'לא נשמר. אולי ההודעה כבר נשלחה.' }, { status: 409 })
      return NextResponse.json({ ok: true })
    }

    case 'template': {
      if (!isSide(input.side)) return NextResponse.json({ error: 'צד לא תקין' }, { status: 400 })
      let draft = null
      if (input.reset !== true) {
        const checked = checkDraft(input)
        if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 })
        draft = checked.draft
      }
      const ok = await saveWelcomeTemplate(input.side, draft)
      if (!ok) return NextResponse.json({ error: 'לא נשמר' }, { status: 500 })
      return NextResponse.json({ ok: true })
    }

    case 'preview': {
      if (isTarget(input.target)) {
        const checked = input.subject !== undefined ? checkDraft(input) : null
        if (checked && !checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 })
        const preview = await previewWelcome(input.target.side, input.target.id, checked?.draft ?? null)
        if (!preview) return NextResponse.json({ error: 'לא פעיל או בלי מייל' }, { status: 404 })
        return NextResponse.json(preview)
      }
      const checked = checkDraft(input)
      if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 })
      return NextResponse.json(previewTemplate(checked.draft))
    }

    default:
      return NextResponse.json({ error: 'פעולה לא מוכרת' }, { status: 400 })
  }
}
