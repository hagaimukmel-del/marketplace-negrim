import { NextRequest, NextResponse } from 'next/server'
import { recordStandEvent, standVisit, visitItem } from '@/lib/expo-visit'
import { checkRateLimit } from '@/lib/rate-limit'
import { getSupabaseAdmin } from '@/lib/supabase-admin'

/**
 * "שמירה": the carpentry keeps a stand, or one item on it, for later. Private
 * (owner, 2026-12-09): nothing is sent, and the supplier sees at most how many
 * saved, never who.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const [{ id }, body] = await Promise.all([params, request.json().catch(() => null)])
  if (typeof body?.on !== 'boolean') return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
  const visit = await standVisit(id)
  if (!visit) return NextResponse.json({ error: 'הביתן לא זמין' }, { status: 404 })
  if (!checkRateLimit(`expo-ev:${visit.carpenter.id}`, 'expoStandEvent').allowed) return NextResponse.json({ error: 'יותר מדי פעולות' }, { status: 429 })
  const item = body.itemId == null ? null : await visitItem(visit.row, body.itemId)
  if (body.itemId != null && !item) return NextResponse.json({ error: 'הפריט לא נמצא' }, { status: 404 })

  const supabase = getSupabaseAdmin()
  const carpenterId = visit.carpenter.id
  if (!body.on) {
    const mine = supabase.from('expo_saves').delete().eq('carpenter_id', carpenterId).eq('stand_id', visit.row.id)
    const { error } = await (item ? mine.eq('item_id', item.id) : mine.is('item_id', null))
    if (error) return NextResponse.json({ error: 'השמירה לא הוסרה. נסו שוב' }, { status: 500 })
    return NextResponse.json({ ok: true, saved: false })
  }
  const { error } = await supabase.from('expo_saves').insert({ carpenter_id: carpenterId, stand_id: visit.row.id, item_id: item?.id ?? null })
  // Already saved, from another tab: that is what was asked for.
  if (error && error.code !== '23505') return NextResponse.json({ error: 'לא נשמר. נסו שוב' }, { status: 500 })
  if (!error) await recordStandEvent(visit, 'save', item)
  return NextResponse.json({ ok: true, saved: true })
}
