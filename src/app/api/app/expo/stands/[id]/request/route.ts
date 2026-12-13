import { NextRequest, NextResponse } from 'next/server'
import { boothLabel, catalogTitle } from '@/lib/expo'
import { isTestName } from '@/lib/email'
import { expoDetailsHtml, expoDetailsSubject } from '@/lib/emails/expo-details'
import { loadSupplierStand } from '@/lib/expo-stand'
import { recordStandEvent, standVisit, visitItem } from '@/lib/expo-visit'
import { queueEmail } from '@/lib/outbox'
import { checkRateLimit } from '@/lib/rate-limit'
import { sharedLimitReached } from '@/lib/rate-limit-shared'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { loadSupplierContacts } from '@/lib/supplier-contact-server'
import { sendSupplierQuestion } from '@/lib/supplier-question-server'

/** The same request again within this time is answered as sent, without a second mail. */
const REPEAT_MS = 10 * 60 * 1000

/**
 * The two actions on a stand that tell the supplier who the carpentry is, and
 * the screen says so beside the button:
 *   'quote': asks for a price on the stand or on an item the regular quote form
 *            does not cover (a free item, or no offer open to a request).
 *   'email': the stand's details are mailed to the carpentry's own address.
 * Either way sendSupplierQuestion() passes on the business name, contact,
 * phone, city and proven email. Nothing else on the stand does.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const [{ id }, body] = await Promise.all([params, request.json().catch(() => null)])
  const kind = body?.kind === 'quote' || body?.kind === 'email' ? (body.kind as 'quote' | 'email') : null
  if (!kind) return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 600) : ''

  const visit = await standVisit(id)
  if (!visit) return NextResponse.json({ error: 'הביתן לא זמין' }, { status: 404 })
  const { row, carpenter } = visit
  const item = body.itemId == null ? null : await visitItem(row, body.itemId)
  if (body.itemId != null && !item) return NextResponse.json({ error: 'הפריט לא נמצא' }, { status: 404 })

  const supabase = getSupabaseAdmin()
  const event = kind === 'quote' ? 'quote_request' : 'email_me'
  let address: string | null = null
  if (kind === 'email') {
    const { data: own } = await supabase.from('carpenters').select('email, email_verified_at').eq('id', carpenter.id).maybeSingle()
    address = own?.email_verified_at ? own.email : null
    if (!address) return NextResponse.json({ error: 'כדי לקבל פרטים במייל צריך לאשר את כתובת המייל שלכם', code: 'verify_email' }, { status: 409 })

    const sameItem = supabase
      .from('expo_events')
      .select('id')
      .eq('carpenter_id', carpenter.id)
      .eq('supplier_id', row.supplier.id)
      .eq('kind', event)
      .gte('created_at', new Date(Date.now() - REPEAT_MS).toISOString())
    const { data: repeated } = await (item ? sameItem.eq('item_id', item.id) : sameItem.is('item_id', null)).limit(1)
    if (repeated?.length) return NextResponse.json({ ok: true, existing: true })
  }

  if (!checkRateLimit(`expo:${carpenter.id}`, 'expoRequest').allowed || (await sharedLimitReached('expoRequest', { side: 'carpenter', id: carpenter.id }))) {
    return NextResponse.json({ error: 'שלחתם הרבה בקשות בשעה האחרונה. נסו שוב מאוחר יותר.' }, { status: 429 })
  }

  const stand = await loadSupplierStand(row.edition, { id: row.supplier.id, logo_url: row.supplier.logoUrl, sells_note: row.supplier.about })
  const about = item?.title ?? 'הביתן שלכם'
  const asked =
    kind === 'quote'
      ? `בקשת הצעת מחיר מהתערוכה על ${item ? `"${about}"` : about}.${note ? `\n\n${note}` : ''}`
      : `ראינו את הביתן שלכם בתערוכה וביקשנו לקבל במייל פרטים על ${item ? `"${about}"` : about}. המייל עם פרטי הביתן כבר נשלח אלינו מהאתר.`
  const sent = await sendSupplierQuestion(carpenter, {
    supplierId: row.supplier.id,
    action: 'inquiry',
    question: asked,
    productId: item?.productId ?? null,
    about: item?.title ?? null,
    topic: kind === 'quote' ? 'בקשת הצעת מחיר מהתערוכה' : 'התעניינות מהתערוכה',
  })
  if (!sent.ok) return NextResponse.json({ error: 'הבקשה לא נשלחה. נסו שוב בעוד רגע' }, { status: sent.status })

  if (address) {
    const contact = (await loadSupplierContacts([row.supplier.id])).get(row.supplier.id) ?? null
    const details = {
      standId: row.id,
      supplierName: row.supplier.name,
      booth: boothLabel(stand.hallNo, stand.boothNo),
      about: row.supplier.about,
      offer: stand.offerText,
      items: item ? [item] : stand.items.slice(0, 10),
      catalogs: stand.media.filter((m) => m.kind === 'catalog').map((m, index) => ({ title: catalogTitle(m.title ?? '') ?? `קטלוג ${index + 1}`, url: m.url })),
      externalUrl: stand.externalUrl,
      phone: contact?.phone ?? contact?.whatsapp ?? null,
    }
    await queueEmail({
      kind: 'expo_details',
      to: address,
      subject: expoDetailsSubject(details),
      html: expoDetailsHtml(details),
      isTest: isTestName(carpenter.business_name, row.supplier.name),
    })
  }
  await recordStandEvent(visit, event, item)
  return NextResponse.json({ ok: true, threadId: sent.threadId }, { status: 201 })
}
