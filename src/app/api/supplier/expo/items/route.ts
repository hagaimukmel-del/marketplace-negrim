import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { EXPO_LIMITS } from '@/lib/expo'
import { refreshReadiness } from '@/lib/expo-stand'
import { expoWriteContext, optionalText, readJson } from '../context'

const UUID = /^[0-9a-f-]{36}$/i
const MAX_ITEMS = 30

/**
 * "חדש לתערוכה": a product from the supplier's own catalogue, or for a service
 * supplier a free item with a title. No price is ever stored or shown here.
 */
export async function POST(request: NextRequest) {
  const context = await expoWriteContext()
  if ('error' in context) return context.error
  const { supplier, edition } = context
  const body = await readJson(request)
  if (!body) return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
  const supabase = getSupabaseAdmin()

  const { count } = await supabase
    .from('expo_items')
    .select('id', { count: 'exact', head: true })
    .eq('edition_id', edition.id)
    .eq('supplier_id', supplier.id)
  if ((count ?? 0) >= MAX_ITEMS) return NextResponse.json({ error: `אפשר עד ${MAX_ITEMS} פריטים לביתן` }, { status: 400 })

  const productId = typeof body.product_id === 'string' && UUID.test(body.product_id) ? body.product_id : null
  const title = optionalText(body, 'title_he', 120)
  if (!productId && !title) return NextResponse.json({ error: 'בחרו מוצר מהקטלוג או כתבו שם לפריט' }, { status: 400 })

  if (productId) {
    // Only a product this supplier sells.
    const { data: offer } = await supabase
      .from('supplier_offers')
      .select('id')
      .eq('product_id', productId)
      .eq('supplier_id', supplier.id)
      .limit(1)
      .maybeSingle()
    if (!offer) return NextResponse.json({ error: 'המוצר לא בקטלוג שלכם' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('expo_items')
    .insert({
      edition_id: edition.id,
      supplier_id: supplier.id,
      product_id: productId,
      title_he: productId ? null : (title as string),
      sort_order: count ?? 0,
    })
    .select('id')
    .single()
  if (error) {
    const duplicate = error.code === '23505'
    return NextResponse.json({ error: duplicate ? 'המוצר כבר בביתן' : error.message }, { status: duplicate ? 409 : 500 })
  }
  await refreshReadiness(edition.id, supplier.id)
  return NextResponse.json({ ok: true, id: data.id })
}

export async function PATCH(request: NextRequest) {
  const context = await expoWriteContext()
  if ('error' in context) return context.error
  const { supplier, edition } = context
  const body = await readJson(request)
  if (!body || typeof body.id !== 'string' || !UUID.test(body.id)) return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })

  const update: { what_new?: string | null; explainer?: string | null; title_he?: string | null; sort_order?: number } = {}
  const whatNew = optionalText(body, 'what_new', EXPO_LIMITS.whatNewMaxChars)
  if (whatNew === false) return NextResponse.json({ error: `"מה חדש" עד ${EXPO_LIMITS.whatNewMaxChars} תווים` }, { status: 400 })
  if (whatNew !== undefined) update.what_new = whatNew
  const explainer = optionalText(body, 'explainer', 1200)
  if (explainer === false) return NextResponse.json({ error: 'ההסבר ארוך מדי' }, { status: 400 })
  if (explainer !== undefined) update.explainer = explainer
  const title = optionalText(body, 'title_he', 120)
  if (title === false) return NextResponse.json({ error: 'השם ארוך מדי' }, { status: 400 })
  if (title !== undefined && title !== null) update.title_he = title
  if (typeof body.sort_order === 'number' && Number.isInteger(body.sort_order) && body.sort_order >= 0) update.sort_order = body.sort_order

  const { error } = await getSupabaseAdmin()
    .from('expo_items')
    .update(update)
    .eq('id', body.id)
    .eq('edition_id', edition.id)
    .eq('supplier_id', supplier.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(request: NextRequest) {
  const context = await expoWriteContext()
  if ('error' in context) return context.error
  const { supplier, edition } = context
  const id = request.nextUrl.searchParams.get('id')
  if (!id || !UUID.test(id)) return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
  const supabase = getSupabaseAdmin()

  // The item's media goes with it (cascade); remove their files too.
  const { data: media } = await supabase.from('expo_media').select('storage_path').eq('item_id', id).eq('supplier_id', supplier.id)
  const { error } = await supabase.from('expo_items').delete().eq('id', id).eq('edition_id', edition.id).eq('supplier_id', supplier.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const paths = (media ?? []).map((row) => row.storage_path)
  if (paths.length) await supabase.storage.from('expo-media').remove(paths)
  await refreshReadiness(edition.id, supplier.id)
  return NextResponse.json({ ok: true })
}
