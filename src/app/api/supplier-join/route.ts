import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit, getClientIP, getRateLimitHeaders, hashIdentifier } from '@/lib/rate-limit'
import { submitSupplierApplication } from '@/lib/supplier-application-server'

/**
 * A supplier applies to sell on the marketplace.
 *
 * A public endpoint that writes, but unlike /api/join it hands back nothing
 * that grants access: an application lands as `pending` and the operator
 * decides. The rules live in lib/supplier-application-server.ts, shared with
 * the exhibition-only sign-up (/api/expo/exhibit).
 */
export async function POST(request: NextRequest) {
  // Each application mails the applicant and the operator, so without a limit
  // the form could send mail from our domain to any address, as often as asked.
  const limit = checkRateLimit(`supplier-join-ip:${hashIdentifier(getClientIP(request))}`, 'supplierJoin')
  if (!limit.allowed) {
    return NextResponse.json({ error: 'יותר מדי בקשות. נסו שוב בעוד שעה' }, { status: 429, headers: getRateLimitHeaders(limit) })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
  }

  try {
    const result = await submitSupplierApplication(body as Record<string, unknown>, 'site')
    return NextResponse.json(result.body, { status: result.status })
  } catch (err) {
    console.error('Supplier join failed:', err)
    return NextResponse.json({ error: 'ההרשמה נכשלה' }, { status: 500 })
  }
}
