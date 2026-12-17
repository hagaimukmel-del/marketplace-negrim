import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { catalogTitle, checkMedia, EXPO_LIMITS } from '@/lib/expo'
import { EXPO_BUCKET, mediaKindOf, mediaPath, ownsMediaPath, pathKind, type MediaKind } from '@/lib/expo-stand'
import { expoWriteContext, optionalText, readJson } from '../context'

const UUID = /^[0-9a-f-]{36}$/i

/**
 * Images and short videos for a stand, in two steps so the file never passes
 * through the site's own server (Vercel caps a request body far below 15MB):
 *   action 'sign':   the limits are checked and a one-time upload URL issued;
 *   action 'commit': after the browser uploaded, the file is recorded. The
 *                    database enforces the limits again (50 images, 10 catalogues, video 60s).
 */
export async function POST(request: NextRequest) {
  const context = await expoWriteContext()
  if ('error' in context) return context.error
  const { supplier, edition } = context
  const body = await readJson(request)
  if (!body) return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })

  const type = typeof body.type === 'string' ? body.type : ''
  const bytes = typeof body.bytes === 'number' ? body.bytes : 0
  const durationSeconds = typeof body.duration_seconds === 'number' ? body.duration_seconds : null
  const itemId = typeof body.item_id === 'string' && UUID.test(body.item_id) ? body.item_id : null
  const kind = mediaKindOf(type)
  const supabase = getSupabaseAdmin()

  if (kind === 'video' && !itemId) return NextResponse.json({ error: 'סרטון שייך לפריט. בחרו פריט קודם' }, { status: 400 })
  if (kind === 'catalog' && itemId) return NextResponse.json({ error: 'קטלוג שייך לביתן, לא לפריט' }, { status: 400 })
  if (itemId) {
    const { data: item } = await supabase
      .from('expo_items')
      .select('id')
      .eq('id', itemId)
      .eq('edition_id', edition.id)
      .eq('supplier_id', supplier.id)
      .maybeSingle()
    if (!item) return NextResponse.json({ error: 'הפריט לא נמצא' }, { status: 404 })
  }

  const countOf = async (k: 'image' | 'catalog') =>
    (
      await supabase
        .from('expo_media')
        .select('id', { count: 'exact', head: true })
        .eq('edition_id', edition.id)
        .eq('supplier_id', supplier.id)
        .eq('kind', k)
    ).count ?? 0
  const [count, catalogs] = await Promise.all([countOf('image'), countOf('catalog')])
  const check = checkMedia({ type, bytes, durationSeconds, imagesSoFar: count, catalogsSoFar: catalogs })
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 })

  if (body.action === 'sign') {
    const path = mediaPath(edition.id, supplier.id, type)
    if (!path) return NextResponse.json({ error: 'סוג קובץ לא נתמך' }, { status: 400 })
    const { data, error } = await supabase.storage.from(EXPO_BUCKET).createSignedUploadUrl(path)
    if (error || !data) return NextResponse.json({ error: error?.message ?? 'ההעלאה נכשלה' }, { status: 500 })
    return NextResponse.json({ ok: true, path, token: data.token })
  }

  if (body.action === 'commit') {
    const path = typeof body.path === 'string' ? body.path : ''
    if (!ownsMediaPath(path, edition.id, supplier.id) || pathKind(path) !== kind) {
      return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
    }
    const folder = path.slice(0, path.lastIndexOf('/'))
    const name = path.slice(path.lastIndexOf('/') + 1)
    const { data: listed } = await supabase.storage.from(EXPO_BUCKET).list(folder, { search: name, limit: 1 })
    const stored = (listed ?? []).find((file) => file.name === name)
    if (!stored) return NextResponse.json({ error: 'הקובץ לא הגיע. נסו שוב' }, { status: 400 })
    const storedBytes = Number((stored.metadata as { size?: number } | null)?.size ?? bytes)

    if (kind === 'video') {
      // One video per item: a new one replaces the old.
      const { data: old } = await supabase.from('expo_media').select('id, storage_path').eq('item_id', itemId as string).eq('kind', 'video')
      if (old?.length) {
        await supabase.from('expo_media').delete().in('id', old.map((row) => row.id))
        await supabase.storage.from(EXPO_BUCKET).remove(old.map((row) => row.storage_path))
      }
    }

    const { data, error } = await supabase
      .from('expo_media')
      .insert({
        edition_id: edition.id,
        supplier_id: supplier.id,
        item_id: itemId,
        kind: kind as MediaKind,
        storage_path: path,
        bytes: storedBytes,
        duration_seconds: kind === 'video' ? durationSeconds : null,
        sort_order: kind === 'catalog' ? catalogs : count,
        title: kind === 'catalog' && typeof body.file_name === 'string' ? catalogTitle(body.file_name) : null,
      })
      .select('id')
      .single()
    if (error) {
      await supabase.storage.from(EXPO_BUCKET).remove([path])
      const limit = error.code === '23514'
      return NextResponse.json({ error: limit ? `עברתם את הגבול: עד ${EXPO_LIMITS.imagesPerStand} תמונות ו-${EXPO_LIMITS.catalogsPerStand} קטלוגים, סרטון עד ${EXPO_LIMITS.videoMaxSeconds} שניות` : error.message }, { status: limit ? 400 : 500 })
    }
    return NextResponse.json({ ok: true, id: data.id })
  }

  return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
}

/** A catalogue's name on the stand. */
export async function PATCH(request: NextRequest) {
  const context = await expoWriteContext()
  if ('error' in context) return context.error
  const { supplier, edition } = context
  const body = await readJson(request)
  const title = body ? optionalText(body, 'title', EXPO_LIMITS.catalogTitleMaxChars) : false
  if (!body || typeof body.id !== 'string' || !UUID.test(body.id) || title === undefined || title === false) {
    return NextResponse.json({ error: `שם הקטלוג עד ${EXPO_LIMITS.catalogTitleMaxChars} תווים` }, { status: 400 })
  }
  const { data, error } = await getSupabaseAdmin()
    .from('expo_media')
    .update({ title })
    .eq('id', body.id)
    .eq('edition_id', edition.id)
    .eq('supplier_id', supplier.id)
    .eq('kind', 'catalog')
    .select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data.length) return NextResponse.json({ error: 'הקטלוג לא נמצא' }, { status: 404 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(request: NextRequest) {
  const context = await expoWriteContext()
  if ('error' in context) return context.error
  const { supplier, edition } = context
  const id = request.nextUrl.searchParams.get('id')
  if (!id || !UUID.test(id)) return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
  const supabase = getSupabaseAdmin()
  const { data: row } = await supabase
    .from('expo_media')
    .select('id, storage_path')
    .eq('id', id)
    .eq('edition_id', edition.id)
    .eq('supplier_id', supplier.id)
    .maybeSingle()
  if (!row) return NextResponse.json({ error: 'הקובץ לא נמצא' }, { status: 404 })
  const { error } = await supabase.from('expo_media').delete().eq('id', row.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  await supabase.storage.from(EXPO_BUCKET).remove([row.storage_path])
  return NextResponse.json({ ok: true })
}
