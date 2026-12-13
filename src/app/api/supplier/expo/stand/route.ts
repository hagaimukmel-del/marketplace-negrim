import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { cleanExternalUrl, EXPO_LIMITS } from '@/lib/expo'
import { refreshReadiness } from '@/lib/expo-stand'
import { expoWriteContext, optionalText, readJson } from '../context'

const UUID = /^[0-9a-f-]{36}$/i

/**
 * The stand itself: the line under the name, the main image, the exhibition
 * offer, the supplier's own link, and "not taking part in this edition". The
 * first save creates the stand. The hall and booth are not the supplier's to
 * choose: it gets them when the stand is ready (lib/expo-stand.ts).
 */
export async function PATCH(request: NextRequest) {
  const context = await expoWriteContext()
  if ('error' in context) return context.error
  const { supplier, edition } = context
  const body = await readJson(request)
  if (!body) return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })

  const update: { tagline?: string | null; hero_media_id?: string | null; offer_text?: string | null; external_url?: string | null; opted_out?: boolean; updated_at: string } = {
    updated_at: new Date().toISOString(),
  }
  const tagline = optionalText(body, 'tagline', EXPO_LIMITS.taglineMaxChars)
  if (tagline === false) return NextResponse.json({ error: `המשפט הקצר עד ${EXPO_LIMITS.taglineMaxChars} תווים` }, { status: 400 })
  if (tagline !== undefined) update.tagline = tagline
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
  if ('hero_media_id' in body) {
    if (body.hero_media_id === null) update.hero_media_id = null
    else {
      // Only an image of this stand.
      const id = typeof body.hero_media_id === 'string' && UUID.test(body.hero_media_id) ? body.hero_media_id : null
      const { data: image } = id
        ? await supabase.from('expo_media').select('id').eq('id', id).eq('edition_id', edition.id).eq('supplier_id', supplier.id).eq('kind', 'image').maybeSingle()
        : { data: null }
      if (!image) return NextResponse.json({ error: 'התמונה לא נמצאה' }, { status: 404 })
      update.hero_media_id = image.id
    }
  }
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
    const { error } = await supabase.from('expo_stands').insert({ ...update, edition_id: edition.id, supplier_id: supplier.id })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }
  await refreshReadiness(edition.id, supplier.id)
  return NextResponse.json({ ok: true })
}
