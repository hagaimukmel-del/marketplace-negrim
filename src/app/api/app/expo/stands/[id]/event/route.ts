import { NextRequest, NextResponse } from 'next/server'
import { isExpoClientEvent } from '@/lib/expo'
import { recordStandEvent, standVisit, visitItem } from '@/lib/expo-visit'
import { checkRateLimit } from '@/lib/rate-limit'

/**
 * A press on a stand: an item opened, a video played, a catalogue, WhatsApp, a
 * call, the supplier's link. Sent with sendBeacon, so nothing waits for it.
 *
 * The browser says only what was pressed and on which item. Who pressed and
 * which supplier come from the session and the stand, never from the request.
 * The supplier is shown counts of these, never names.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const [{ id }, body] = await Promise.all([params, request.json().catch(() => null)])
  if (!isExpoClientEvent(body?.kind)) return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
  const visit = await standVisit(id)
  if (!visit) return NextResponse.json({ error: 'הביתן לא זמין' }, { status: 404 })
  if (!checkRateLimit(`expo-ev:${visit.carpenter.id}`, 'expoStandEvent').allowed) return NextResponse.json({ error: 'יותר מדי פעולות' }, { status: 429 })

  const item = body.itemId == null ? null : await visitItem(visit.row, body.itemId)
  if (body.itemId != null && !item) return NextResponse.json({ error: 'הפריט לא נמצא' }, { status: 404 })
  await recordStandEvent(visit, body.kind, item)
  return NextResponse.json({ ok: true })
}
