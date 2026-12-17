import { NextRequest, NextResponse } from 'next/server'
import { isAdmin } from '@/lib/admin-auth'
import { setExpoDoor } from '@/lib/expo-server'

/** Opens or closes the exhibition's door for carpentries (operator only). */
export async function POST(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
  }
  const open = (body as { open?: unknown } | null)?.open
  if (typeof open !== 'boolean') return NextResponse.json({ error: 'חסר open' }, { status: 400 })

  const result = await setExpoDoor(open)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 500 })
  return NextResponse.json({ ok: true, open })
}
