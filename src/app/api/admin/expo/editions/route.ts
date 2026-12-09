import { NextRequest, NextResponse } from 'next/server'
import { isAdmin } from '@/lib/admin-auth'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { parseEditionInput } from '@/lib/expo'

async function readBody(request: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json()
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/**
 * The operator creates an edition (POST) or changes one (PATCH with id).
 * Creating the first edition is what opens the stand editor to suppliers;
 * the door for carpentries stays a separate switch.
 */
export async function POST(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await readBody(request)
  if (!body) return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
  const parsed = parseEditionInput(body)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const { data, error } = await getSupabaseAdmin().from('expo_editions').insert(parsed.value).select('id').single()
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'כבר יש מהדורה עם המספר הזה' }, { status: 409 })
    console.error('Expo edition insert failed:', error)
    return NextResponse.json({ error: 'השמירה נכשלה' }, { status: 500 })
  }
  return NextResponse.json({ ok: true, id: data.id })
}

export async function PATCH(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await readBody(request)
  if (!body || typeof body.id !== 'string') return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
  const parsed = parseEditionInput(body)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const { data, error } = await getSupabaseAdmin().from('expo_editions').update(parsed.value).eq('id', body.id).select('id')
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'כבר יש מהדורה עם המספר הזה' }, { status: 409 })
    console.error('Expo edition update failed:', error)
    return NextResponse.json({ error: 'השמירה נכשלה' }, { status: 500 })
  }
  if (!data?.length) return NextResponse.json({ error: 'המהדורה לא נמצאה' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
