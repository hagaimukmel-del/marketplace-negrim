import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { cleanExternalUrl, EXPO_LIMITS, isHallKey } from '@/lib/expo'
import { refreshReadiness } from '@/lib/expo-stand'
import { expoWriteContext, optionalText, readJson } from '../context'

/**
 * The stand itself: hall, the exhibition offer, the supplier's own link, and
 * "not taking part in this edition". The first save creates the stand, so it
 * must name a hall.
 */
export async function PATCH(request: NextRequest) {
  const context = await expoWriteContext()
  if ('error' in context) return context.error
  const { supplier, edition } = context
  const body = await readJson(request)
  if (!body) return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })

  const update: { hall?: string; offer_text?: string | null; external_url?: string | null; opted_out?: boolean; updated_at: string } = {
    updated_at: new Date().toISOString(),
  }
  if ('hall' in body) {
    if (!isHallKey(body.hall)) return NextResponse.json({ error: 'בחרו אולם' }, { status: 400 })
    update.hall = body.hall
  }
  const offer = optionalText(body, 'offer_text', EXPO_LIMITS.offerMaxChars)
  if (offer === false) return NextResponse.json({ error: `הצעת התערוכה עד ${EXPO_LIMITS.offerMaxChars} תווים` }, { status: 400 })
  if (offer !== undefined) update.offer_text = offer
  if ('external_url' in body) {
    if (body.external_url === null || body.external_url === '') update.external_url = null
    else {
      const url = cleanExternalUrl(body.external_url)
      if (!url) return NextResponse.json({ error: 'קישור צריך להתחיל ב-https://' }, { status: 400 })
      update.external_url = url
    }
  }
  if ('opted_out' in body) {
    if (typeof body.opted_out !== 'boolean') return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
    update.opted_out = body.opted_out
  }

  const supabase = getSupabaseAdmin()
  const { data: existing } = await supabase
    .from('expo_stands')
    .select('id')
    .eq('edition_id', edition.id)
    .eq('supplier_id', supplier.id)
    .maybeSingle()

  if (existing) {
    const { error } = await supabase.from('expo_stands').update(update).eq('id', existing.id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  } else {
    if (!update.hall) return NextResponse.json({ error: 'בחרו קודם באיזה אולם הביתן' }, { status: 400 })
    const { error } = await supabase.from('expo_stands').insert({ ...update, hall: update.hall, edition_id: edition.id, supplier_id: supplier.id })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }
  await refreshReadiness(edition.id, supplier.id)
  return NextResponse.json({ ok: true })
}
