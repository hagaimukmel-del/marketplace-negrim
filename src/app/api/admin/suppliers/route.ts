import { NextRequest, NextResponse } from 'next/server'
import { isAdmin } from '@/lib/admin-auth'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { isTestName, sendEmail } from '@/lib/email'
import { supplierApprovedHtml, supplierApprovedSubject } from '@/lib/emails/supplier-approved'
import type { Database } from '@/lib/database.types'

type SupplierUpdate = Database['public']['Tables']['suppliers']['Update']

const LOGO_BUCKET = 'supplier-logos'
const LOGO_MAX_BYTES = 2 * 1024 * 1024
const LOGO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/svg+xml']

const DECISIONS = ['approved', 'rejected', 'pending', 'blocked'] as const
type Decision = (typeof DECISIONS)[number]

function isDecision(value: unknown): value is Decision {
  return typeof value === 'string' && (DECISIONS as readonly string[]).includes(value)
}

function trimmed(value: unknown, max = 200): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim()
  return text ? text.slice(0, max) : null
}

/** Last nine digits, so one business cannot arrive twice under a different format. */
function normalisePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  return digits.length >= 9 ? digits.slice(-9) : null
}

/** ח.פ / ע.מ is nine digits; eight is accepted because older numbers exist. */
function normaliseBusinessId(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  return digits.length === 8 || digits.length === 9 ? digits : null
}

function optionalNumber(
  value: unknown,
  { integer = false }: { integer?: boolean } = {}
): number | null | 'invalid' {
  if (value === undefined || value === null || value === '') return null
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 0) return 'invalid'
  if (integer && !Number.isInteger(parsed)) return 'invalid'
  return parsed
}

/**
 * Open a supplier from the console.
 *
 * The first suppliers are recruited by phone and by meeting, not by filling in
 * a web form, so the operator needs to be able to set one up himself. One
 * created here is approved by definition - he created it - and is marked
 * source = 'admin' so inbound applications stay distinguishable later.
 *
 * Note that a supplier with no offers is invisible to carpenters: creating one
 * records the relationship, it does not put anything in the catalogue.
 */
export async function POST(request: NextRequest) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()

    const companyName = trimmed(body.company_name, 120)
    if (!companyName) {
      return NextResponse.json({ error: 'צריך שם חברה' }, { status: 400 })
    }

    const businessId =
      typeof body.business_id === 'string' ? normaliseBusinessId(body.business_id) : null
    if (!businessId) {
      return NextResponse.json({ error: 'ח.פ / ע.מ צריך להיות 9 ספרות' }, { status: 400 })
    }

    const email = trimmed(body.email, 160)?.toLowerCase() ?? null
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'כתובת מייל לא תקינה' }, { status: 400 })
    }

    const phoneRaw = trimmed(body.phone, 40)
    const phoneKey = phoneRaw ? normalisePhone(phoneRaw) : null
    if (phoneRaw && !phoneKey) {
      return NextResponse.json({ error: 'מספר טלפון לא תקין' }, { status: 400 })
    }

    const minOrder = optionalNumber(body.min_order_value_excl_vat)
    if (minOrder === 'invalid') {
      return NextResponse.json({ error: 'מינימום הזמנה לא תקין' }, { status: 400 })
    }

    const leadTime = optionalNumber(body.default_lead_time_days, { integer: true })
    if (leadTime === 'invalid') {
      return NextResponse.json({ error: 'זמן אספקה לא תקין' }, { status: 400 })
    }

    const { data, error } = await getSupabaseAdmin()
      .from('suppliers')
      .insert({
        company_name: companyName,
        business_id: businessId,
        contact_name: trimmed(body.contact_name, 120),
        phone: phoneRaw,
        phone_key: phoneKey,
        email,
        city: trimmed(body.city, 80),
        address: trimmed(body.address, 200),
        sells_note: trimmed(body.sells_note, 600),
        min_order_value_excl_vat: minOrder,
        default_lead_time_days: leadTime,
        pickup_address: trimmed(body.pickup_address, 200),
        // Opened by the operator, so there is nobody left to approve it.
        status: 'approved',
        is_verified: true,
        source: 'admin',
        decided_at: new Date().toISOString(),
      })
      .select('id')
      .single()

    if (error) {
      const duplicate = error.code === '23505'
      return NextResponse.json(
        { error: duplicate ? 'ח.פ או טלפון כאלה כבר רשומים אצל ספק אחר' : error.message },
        { status: duplicate ? 409 : 500 }
      )
    }

    return NextResponse.json({ ok: true, id: data.id }, { status: 201 })
  } catch (err) {
    console.error('Supplier create failed:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed' },
      { status: 500 }
    )
  }
}

/**
 * Decide on an application, or edit a supplier's details.
 *
 * Both live here because both are one PATCH on one row, and the screen presents
 * them as one card. `is_verified` is kept in step with `status` because older
 * code still reads the boolean, and two fields disagreeing about whether a
 * supplier is real is the sort of split that only surfaces months later.
 *
 * `business_id` is editable only here, never by the supplier: it is the unique
 * key, so a supplier able to change it could collide with another or walk away
 * from a rejection.
 *
 * A multipart body is a logo upload instead - same route because it is the same
 * row, and the content type says which.
 */
export async function PATCH(request: NextRequest) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const contentType = request.headers.get('content-type') ?? ''

    // ---- logo upload ----------------------------------------------------
    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData()
      const id = form.get('id')
      const file = form.get('file')

      if (typeof id !== 'string' || !(file instanceof File)) {
        return NextResponse.json({ error: 'חסר מזהה ספק או קובץ' }, { status: 400 })
      }
      if (!LOGO_TYPES.includes(file.type)) {
        return NextResponse.json(
          { error: 'קובץ תמונה בלבד (JPG, PNG, WEBP, SVG)' },
          { status: 415 }
        )
      }
      if (file.size > LOGO_MAX_BYTES) {
        return NextResponse.json({ error: 'הקובץ גדול מ-2MB' }, { status: 413 })
      }

      const supabase = getSupabaseAdmin()
      const extension = file.type.split('/')[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg')
      // The id keeps one logo per supplier; the timestamp busts any CDN copy
      // of the one it replaces.
      const path = `${id}/${Date.now()}.${extension}`

      const { error: uploadError } = await supabase.storage
        .from(LOGO_BUCKET)
        .upload(path, file, { contentType: file.type, upsert: true })

      if (uploadError) {
        return NextResponse.json({ error: uploadError.message }, { status: 500 })
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from(LOGO_BUCKET).getPublicUrl(path)

      const { error } = await supabase
        .from('suppliers')
        .update({ logo_url: publicUrl, updated_at: new Date().toISOString() })
        .eq('id', id)

      if (error) return NextResponse.json({ error: error.message }, { status: 500 })

      return NextResponse.json({ ok: true, logo_url: publicUrl })
    }

    // ---- field edit -----------------------------------------------------
    const body = await request.json()
    if (typeof body.id !== 'string') {
      return NextResponse.json({ error: 'חסר מזהה ספק' }, { status: 400 })
    }

    const update: SupplierUpdate = { updated_at: new Date().toISOString() }

    // What it was before, so unblocking a supplier does not send them the
    // "you've been approved" welcome a second time.
    const { data: before } =
      body.status !== undefined
        ? await getSupabaseAdmin().from('suppliers').select('status').eq('id', body.id).maybeSingle()
        : { data: null }

    // ---- the decision ----
    if (body.status !== undefined) {
      if (!isDecision(body.status)) {
        return NextResponse.json({ error: 'החלטה לא תקינה' }, { status: 400 })
      }
      update.status = body.status
      update.is_verified = body.status === 'approved'
      update.decided_at = body.status === 'pending' ? null : new Date().toISOString()
    }

    // ---- the details ----
    if (body.company_name !== undefined) {
      const companyName = trimmed(body.company_name, 120)
      if (!companyName) {
        return NextResponse.json({ error: 'צריך שם חברה' }, { status: 400 })
      }
      update.company_name = companyName
    }

    if (body.business_id !== undefined) {
      const businessId = normaliseBusinessId(String(body.business_id))
      if (!businessId) {
        return NextResponse.json({ error: 'ח.פ / ע.מ צריך להיות 9 ספרות' }, { status: 400 })
      }
      update.business_id = businessId
    }

    if (body.email !== undefined) {
      const email = trimmed(body.email, 160)?.toLowerCase() ?? null
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json({ error: 'כתובת מייל לא תקינה' }, { status: 400 })
      }
      update.email = email
    }

    if (body.phone !== undefined) {
      const phoneRaw = trimmed(body.phone, 40)
      const phoneKey = phoneRaw ? normalisePhone(phoneRaw) : null
      if (phoneRaw && !phoneKey) {
        return NextResponse.json({ error: 'מספר טלפון לא תקין' }, { status: 400 })
      }
      update.phone = phoneRaw
      update.phone_key = phoneKey
    }

    // "הפוך לספק באתר": an exhibition-only supplier becomes a full one. Both
    // together, so it is never left out of the catalogue with a full console,
    // or in the catalogue with the exhibition-only one. One way only: making a
    // supplier exhibition-only happens through /expo/exhibit.
    if (body.expo_only !== undefined) {
      if (body.expo_only !== false) {
        return NextResponse.json({ error: 'אפשר רק להפוך מציג לספק באתר' }, { status: 400 })
      }
      update.expo_only = false
      update.hidden_from_site = false
    }

    // Explicit null clears it; the UI sends that from "הסר לוגו".
    if (body.logo_url === null) update.logo_url = null

    if (body.contact_name !== undefined) update.contact_name = trimmed(body.contact_name, 120)
    if (body.city !== undefined) update.city = trimmed(body.city, 80)
    if (body.address !== undefined) update.address = trimmed(body.address, 200)
    if (body.pickup_address !== undefined) update.pickup_address = trimmed(body.pickup_address, 200)
    if (body.sells_note !== undefined) update.sells_note = trimmed(body.sells_note, 600)

    if (body.min_order_value_excl_vat !== undefined) {
      const minOrder = optionalNumber(body.min_order_value_excl_vat)
      if (minOrder === 'invalid') {
        return NextResponse.json({ error: 'מינימום הזמנה לא תקין' }, { status: 400 })
      }
      update.min_order_value_excl_vat = minOrder
    }

    if (body.default_lead_time_days !== undefined) {
      const leadTime = optionalNumber(body.default_lead_time_days, { integer: true })
      if (leadTime === 'invalid') {
        return NextResponse.json({ error: 'זמן אספקה לא תקין' }, { status: 400 })
      }
      update.default_lead_time_days = leadTime
    }

    const { data: decided, error } = await getSupabaseAdmin()
      .from('suppliers')
      .update(update)
      .eq('id', body.id)
      .select('company_name, contact_name, email, token, status')
      .maybeSingle()

    if (error) {
      const duplicate = error.code === '23505'
      return NextResponse.json(
        { error: duplicate ? 'ח.פ או טלפון כאלה כבר רשומים אצל ספק אחר' : error.message },
        { status: duplicate ? 409 : 500 }
      )
    }

    // Approving somebody and telling nobody leaves them exactly where they
    // were. The link in this message is the only way into their console, so
    // the approval and the email are the same act.
    //
    // A rejection is deliberately silent: there is nothing useful to say that
    // does not invite an argument, and the operator can pick up the phone.
    let emailed = false
    const newlyApproved =
      body.status === 'approved' && before?.status !== 'approved' && before?.status !== 'blocked'
    if (newlyApproved && decided?.email && decided.token) {
      // Read apart from the update: on a database without migration
      // 20261217120000 every supplier is a full one.
      const { data: expoRow } = await getSupabaseAdmin().from('suppliers').select('expo_only').eq('id', body.id).maybeSingle()
      const expoOnly = Boolean(expoRow?.expo_only)
      const result = await sendEmail({
        to: decided.email,
        subject: supplierApprovedSubject(expoOnly),
        html: supplierApprovedHtml({
          companyName: decided.company_name,
          contactName: decided.contact_name,
          token: decided.token,
          expoOnly,
        }),
        isTest: isTestName(decided.company_name),
      })
      emailed = result.sent
    }

    return NextResponse.json({ ok: true, emailed })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed' },
      { status: 500 }
    )
  }
}

/**
 * What deleting a supplier would take with it, worked out before anything is
 * touched: their prices, the products nobody else sells (which go), and the
 * products another supplier also sells (which stay).
 */
async function deletionImpact(supplierId: string) {
  const supabase = getSupabaseAdmin()

  const [{ count: lines }, { data: offers }] = await Promise.all([
    supabase.from('order_items').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId),
    supabase.from('supplier_offers').select('product_id, products(name_he)').eq('supplier_id', supplierId),
  ])

  const productIds = [...new Set((offers ?? []).map((offer) => offer.product_id))]
  const { data: others } = productIds.length
    ? await supabase
        .from('supplier_offers')
        .select('product_id')
        .in('product_id', productIds)
        .neq('supplier_id', supplierId)
    : { data: [] as { product_id: string }[] }

  const shared = new Set((others ?? []).map((row) => row.product_id))
  const nameOf = new Map(
    (offers ?? []).map((offer) => [
      offer.product_id,
      (offer.products as { name_he: string } | null)?.name_he ?? '',
    ])
  )

  return {
    orderLines: lines ?? 0,
    offers: offers?.length ?? 0,
    soleProducts: productIds
      .filter((productId) => !shared.has(productId))
      .map((productId) => ({ id: productId, name_he: nameOf.get(productId) ?? '' })),
    sharedProducts: productIds.filter((productId) => shared.has(productId)).length,
  }
}

/** The warning shown before a supplier is deleted. Reads only. */
export async function GET(request: NextRequest) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const id = request.nextUrl.searchParams.get('impact')
  if (!id) return NextResponse.json({ error: 'חסר מזהה ספק' }, { status: 400 })

  const impact = await deletionImpact(id)
  return NextResponse.json({
    ok: true,
    orderLines: impact.orderLines,
    offers: impact.offers,
    soleProducts: impact.soleProducts.map((product) => product.name_he),
    sharedProducts: impact.sharedProducts,
  })
}

/**
 * Remove a supplier for good, with their prices.
 *
 * Refused once they have order lines: those lines are the record of who sold
 * what, and commission is calculated from them. A supplier who traded is
 * blocked, not deleted. One who never sold anything — an application, a test,
 * a duplicate — can go, and so can the products only they created, as long as
 * nobody else sells them.
 */
export async function DELETE(request: NextRequest) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const id = request.nextUrl.searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'חסר מזהה ספק' }, { status: 400 })

    const supabase = getSupabaseAdmin()

    const { count: lines } = await supabase
      .from('order_items')
      .select('id', { count: 'exact', head: true })
      .eq('supplier_id', id)

    if ((lines ?? 0) > 0) {
      return NextResponse.json(
        { error: 'לספק הזה יש הזמנות, ולכן אי אפשר למחוק אותו. אפשר לחסום אותו במקום.' },
        { status: 409 }
      )
    }

    const impact = await deletionImpact(id)

    const { data: removed, error } = await supabase
      .from('suppliers')
      .delete()
      .eq('id', id)
      .select('id')
      .maybeSingle()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!removed) return NextResponse.json({ error: 'הספק לא נמצא' }, { status: 404 })

    // Their prices went with them (cascade). Products only they sold go too —
    // or are switched off if something still points at them. A product another
    // supplier also sells is never touched: it is that supplier's listing too.
    for (const product of impact.soleProducts) {
      const { error: productError } = await supabase.from('products').delete().eq('id', product.id)
      if (productError) {
        await supabase
          .from('products')
          .update({ is_active: false, updated_at: new Date().toISOString() })
          .eq('id', product.id)
      }
    }

    return NextResponse.json({
      ok: true,
      deletedProducts: impact.soleProducts.length,
      keptProducts: impact.sharedProducts,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed' },
      { status: 500 }
    )
  }
}
