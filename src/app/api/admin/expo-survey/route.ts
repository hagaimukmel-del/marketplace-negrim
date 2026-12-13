import { NextResponse } from 'next/server'
import { isAdmin } from '@/lib/admin-auth'
import { TARGET_KEYS, isStatus, type TargetKey } from '@/lib/expo-survey'
import { setTargets, updateResponse } from '@/lib/expo-survey-server'

const UUID = /^[0-9a-f-]{36}$/i

/**
 * The operator's changes on /admin/expo-survey:
 * - status { id, status }: the follow-up on one response
 * - note { id, note }: the operator's own note on it
 * - targets { values }: the four goals of the test
 */
export async function POST(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const input = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!input) return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })

  if (input.action === 'status' || input.action === 'note') {
    if (typeof input.id !== 'string' || !UUID.test(input.id)) return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
    if (input.action === 'status') {
      if (!isStatus(input.status)) return NextResponse.json({ error: 'סטטוס לא תקין' }, { status: 400 })
      return (await updateResponse(input.id, { status: input.status })) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'לא נשמר' }, { status: 500 })
    }
    const note = typeof input.note === 'string' ? input.note.trim().slice(0, 1000) : ''
    return (await updateResponse(input.id, { adminNote: note || null })) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'לא נשמר' }, { status: 500 })
  }

  if (input.action === 'targets') {
    const raw = (input.values && typeof input.values === 'object' ? input.values : {}) as Record<string, unknown>
    const values: Partial<Record<TargetKey, number>> = {}
    for (const key of TARGET_KEYS) {
      const value = raw[key]
      if (value === undefined) continue
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 100000) {
        return NextResponse.json({ error: 'יעד לא תקין' }, { status: 400 })
      }
      values[key] = value
    }
    return (await setTargets(values)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'לא נשמר' }, { status: 500 })
  }

  return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
}
