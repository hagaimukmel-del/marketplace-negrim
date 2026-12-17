import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit, getClientIP, getRateLimitHeaders, hashIdentifier } from '@/lib/rate-limit'
import { submitSupplierApplication } from '@/lib/supplier-application-server'
import { expoExhibitorsViewer } from '@/lib/expo-exhibit-server'

/**
 * A company signs up to exhibit in the exhibition only (owner, 2026-12-17).
 *
 * The same application as /api/supplier-join, with the same rules and the
 * same flood limit (the two share one counter per network, so the forms
 * cannot be used in turn to send twice the mail). The supplier lands pending,
 * hidden from the site and marked expo_only; nothing here grants access.
 * Closed (404) until EXPO_EXHIBITORS_OPEN, except to the operator.
 */
export async function POST(request: NextRequest) {
  const viewer = await expoExhibitorsViewer()
  if (!viewer.visible) return NextResponse.json({ error: 'Not found' }, { status: 404 })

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
    const result = await submitSupplierApplication(body as Record<string, unknown>, 'expo')
    return NextResponse.json(result.body, { status: result.status })
  } catch (err) {
    console.error('Expo exhibitor sign-up failed:', err)
    return NextResponse.json({ error: 'ההרשמה נכשלה' }, { status: 500 })
  }
}
