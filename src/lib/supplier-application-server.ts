import 'server-only'

import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { TERMS_VERSION } from '@/lib/terms'
import { isRegionKey } from '@/lib/regions'
import { isTestName, operatorEmail, sendEmail } from '@/lib/email'
import { formatPhone, validPhoneKey } from '@/lib/phone'
import { cleanRef } from '@/lib/landing-ref'
import {
  applicationReceivedHtml,
  applicationReceivedSubject,
  newApplicationHtml,
  newApplicationSubject,
  type SupplierApplication,
} from '@/lib/emails/supplier-application'

/**
 * A supplier applies: to sell on the marketplace (/supplier/join), or to
 * exhibit in the exhibition only (/expo/exhibit, owner 2026-12-17).
 *
 * Both land as a `pending` supplier the operator approves; nothing here grants
 * access. Identity is the company number, unique in the table and also the
 * entity that will issue invoices. The phone is matched too, as its last nine
 * digits, so one business cannot arrive twice under a typo.
 *
 * An exhibition-only applicant is hidden from the site and marked expo_only:
 * once approved, its console opens on the stand editor. It is not asked where
 * it delivers, since it sells nothing through the site.
 */

export type ApplicationKind = 'site' | 'expo'

export type ApplicationResult = { status: number; body: Record<string, unknown> }

/** ח.פ / ע.מ is nine digits; eight is accepted because older numbers exist. */
export function normaliseBusinessId(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  return digits.length === 8 || digits.length === 9 ? digits : null
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.slice(0, max)
}

/** What the applicant is told, per state. Never says why one was rejected. */
const ALREADY: Record<string, string> = {
  pending: 'כבר קיבלנו את הבקשה שלכם והיא ממתינה לאישור. נחזור אליכם בהקדם.',
  approved: 'הספק הזה כבר רשום ומאושר. אם אינכם מצליחים להיכנס, צרו קשר.',
  rejected: 'לא ניתן להשלים את ההרשמה. צרו קשר ונבדוק.',
}

/** A supplier already on the site has a stand already: no second sign-up. */
const ALREADY_EXPO: Record<string, string> = {
  ...ALREADY,
  approved: 'העסק הזה כבר רשום. הביתן שלכם בתערוכה נמצא בממשק הספק, תחת "הביתן שלי". אם אינכם מצליחים להיכנס, צרו קשר.',
}

function bad(error: string, status = 400): ApplicationResult {
  return { status, body: { error } }
}

export async function submitSupplierApplication(body: Record<string, unknown>, kind: ApplicationKind): Promise<ApplicationResult> {
  const expoOnly = kind === 'expo'
  const already = expoOnly ? ALREADY_EXPO : ALREADY

  const companyName = text(body.company_name, 120)
  const businessId = typeof body.business_id === 'string' ? normaliseBusinessId(body.business_id) : null
  const phone = typeof body.phone === 'string' ? validPhoneKey(body.phone) : null

  if (!companyName) return bad('צריך שם חברה')
  if (!businessId) return bad('ח.פ / ע.מ צריך להיות 9 ספרות')
  if (!phone) return bad('מספר טלפון לא תקין')

  // Orders, quote requests and messages arrive by email; a supplier without
  // one would see them only when it happens to open the console.
  const email = text(body.email, 160)?.toLowerCase() ?? null
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return bad(email ? 'כתובת מייל לא תקינה' : expoOnly ? 'צריך כתובת מייל: אליה נשלח קישור הכניסה' : 'צריך כתובת מייל: אליה מגיעות ההזמנות')
  }

  const regions = Array.isArray(body.delivery_regions)
    ? [...new Set((body.delivery_regions as unknown[]).filter(isRegionKey))]
    : []
  if (!expoOnly && regions.length === 0) return bad('צריך לסמן לאן אתם מספקים')

  if (body.accept_terms !== true) return bad('צריך לאשר את התקנון')

  const supabase = getSupabaseAdmin()

  // Matched before inserting so the applicant gets a sentence that fits their
  // actual state, rather than a unique-constraint error.
  const { data: existing } = await supabase
    .from('suppliers')
    .select('status, business_id')
    .or(`business_id.eq.${businessId},phone_key.eq.${phone}`)
    .limit(1)
    .maybeSingle()

  // Matching on the phone but not the company number is almost always a
  // mistyped digit, and "your application is pending" sends them away
  // puzzled. Say which field collided.
  if (existing && existing.business_id !== businessId) {
    return bad('מספר הטלפון הזה כבר רשום אצל ספק אחר. בדקו את המספר, או צרו קשר.', 409)
  }
  if (existing) {
    return { status: 200, body: { ok: true, existing: true, status: existing.status, message: already[existing.status] } }
  }

  const contactName = text(body.contact_name, 120)
  const city = text(body.city, 80)
  const sellsNote = text(body.sells_note, 600)

  const { data: created, error } = await supabase
    .from('suppliers')
    .insert({
      company_name: companyName,
      business_id: businessId,
      contact_name: contactName,
      phone: formatPhone(text(body.phone, 40)),
      phone_key: phone,
      email,
      city,
      sells_note: sellsNote,
      status: 'pending',
      source: 'self',
      is_verified: false,
      terms_accepted_at: new Date().toISOString(),
      terms_version: TERMS_VERSION,
      // Out of the catalogue from the first moment, not after a second write
      // that could fail and leave an exhibitor in the carpenters' search.
      ...(expoOnly ? { hidden_from_site: true, expo_only: true } : {}),
    })
    .select('id')
    .single()

  if (error) {
    // Both business_id and phone_key are unique; either can lose a race with
    // a second submission that arrived between the check above and here.
    if (error.code === '23505') {
      return { status: 200, body: { ok: true, existing: true, status: 'pending', message: already.pending } }
    }
    console.error('Supplier application failed:', error)
    return bad('ההרשמה נכשלה', 500)
  }

  if (!expoOnly) {
    // Saved apart from the insert: on a database without migration
    // 20261008130000 the regions are lost but the application is not.
    const { error: regionsError } = await supabase.from('suppliers').update({ delivery_regions: regions }).eq('id', created.id)
    if (regionsError) console.error('Supplier join: delivery regions not saved:', regionsError)
  }

  // Two messages: registering and hearing nothing reads as a form that
  // swallowed your details, and the operator should not have to open the
  // console to learn that somebody applied. Awaited but non-fatal: the
  // application is already saved.
  const application: SupplierApplication = {
    companyName,
    businessId,
    contactName,
    phone: formatPhone(text(body.phone, 40)),
    email,
    city,
    sellsNote,
    // The link's ref / utm, so the operator knows which channel worked.
    source: cleanRef(body.ref),
    expoOnly,
  }

  await sendEmail({
    to: email,
    subject: applicationReceivedSubject(application),
    html: applicationReceivedHtml(application),
    isTest: isTestName(companyName),
  }).catch((err) => console.error('Supplier application: applicant mail failed:', err))

  await sendEmail({
    to: operatorEmail(),
    subject: newApplicationSubject(application),
    html: newApplicationHtml(application),
  }).catch((err) => console.error('Supplier application: operator alert failed:', err))

  return { status: 201, body: { ok: true, existing: false, status: 'pending' } }
}
