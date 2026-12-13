import { NextRequest, NextResponse } from 'next/server'
import { getSessionCarpenter } from '@/lib/carpenter-auth'
import { checkRateLimit } from '@/lib/rate-limit'
import { sendSupplierQuestion } from '@/lib/supplier-question-server'
import { sharedLimitReached } from '@/lib/rate-limit-shared'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * POST /api/carpenter/contact-supplier
 *
 * A carpenter's question to a supplier, from "שאלה לספק" in the agent chat.
 * Stored in supplier_contact_requests (shown in the supplier console) and
 * emailed to the supplier with the carpenter's phone, so the answer goes
 * straight between them. Types: inquiry, support (quote_request is refused;
 * a price is asked for through /api/carpenter/quotes).
 *
 * It also opens a message thread (T-025), so the supplier can answer inside
 * the site. Best-effort: a database without the messages tables still logs
 * and emails the question.
 */
export async function POST(request: NextRequest) {
  try {
    const carpenter = await getSessionCarpenter()
    if (!carpenter) {
      return NextResponse.json({ error: 'חייב להיות מחובר' }, { status: 401 })
    }

    const body = await request.json()
    const { supplierId, action, message, productId } = body

    if (typeof supplierId !== 'string' || !UUID.test(supplierId) || !action || typeof message !== 'string' || !message.trim()) {
      return NextResponse.json(
        { error: 'supplierId, action, and message required' },
        { status: 400 }
      )
    }
    if (productId != null && (typeof productId !== 'string' || !UUID.test(productId))) {
      return NextResponse.json({ error: 'invalid productId' }, { status: 400 })
    }

    // A price is asked for through /api/carpenter/quotes, where the quote
    // rules apply (stage 1 RFQ plan). A free-text "quote_request" here would
    // go around them, so new ones are refused; old rows keep the type.
    if (action === 'quote_request') {
      return NextResponse.json({ error: 'בקשת הצעת מחיר נשלחת מדף המוצר', code: 'use_quote_request' }, { status: 400 })
    }
    // Mirrors the check constraint on supplier_contact_requests.action_type
    if (!['inquiry', 'support'].includes(action)) {
      return NextResponse.json({ error: 'invalid action' }, { status: 400 })
    }

    // Each question is an email in a supplier's inbox
    if (!checkRateLimit(carpenter.id, 'supplierQuestion').allowed || (await sharedLimitReached('supplierQuestion', { side: 'carpenter', id: carpenter.id }))) {
      return NextResponse.json({ error: 'שלחת הרבה שאלות בשעה האחרונה. נסה שוב מאוחר יותר.' }, { status: 429 })
    }

    const sent = await sendSupplierQuestion(carpenter, {
      supplierId,
      action: action as 'inquiry' | 'support',
      question: message,
      productId: productId || null,
    })
    if (!sent.ok) return NextResponse.json({ error: sent.error }, { status: sent.status })

    return NextResponse.json({ success: true, emailed: sent.emailed }, { status: 201 })
  } catch (err) {
    console.error('Contact supplier error:', err)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
