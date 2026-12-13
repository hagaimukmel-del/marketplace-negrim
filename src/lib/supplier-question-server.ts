import 'server-only'

import type { SessionCarpenter } from '@/lib/carpenter-auth'
import { isTestName } from '@/lib/email'
import { supplierQuestionHtml, supplierQuestionSubject } from '@/lib/emails/supplier-question'
import { startThread } from '@/lib/messages'
import { notify } from '@/lib/notifications'
import { getSupabaseAdmin } from '@/lib/supabase-admin'

export type QuestionResult = { ok: true; emailed: boolean; threadId: string | null } | { ok: false; status: number; error: string }

/**
 * A carpentry turns to one supplier in writing: from "שאלה לספק" in the agent
 * chat, and from a stand in the exhibition ("בקשת הצעת מחיר", "שלחו לי במייל").
 *
 * THIS IS WHERE THE SUPPLIER LEARNS WHO THE CARPENTRY IS. The supplier's mail,
 * its bell and the conversation carry the business name, contact name, phone,
 * city, and the email only once the carpentry proved it is theirs.
 *
 * Saved in supplier_contact_requests, opened as a message thread so the
 * supplier can answer in the site, and mailed through the outbox. The thread
 * is best effort. Callers check the session and the rate limits first.
 */
export async function sendSupplierQuestion(
  carpenter: SessionCarpenter,
  input: {
    supplierId: string
    action: 'inquiry' | 'support'
    question: string
    productId?: string | null
    /** What it is about, when it is not a catalogue product (a free item on a stand). */
    about?: string | null
    /** Replaces "שאלה" in the subject and the heading: "בקשת הצעת מחיר מהתערוכה". */
    topic?: string
  }
): Promise<QuestionResult> {
  const supabase = getSupabaseAdmin()
  const [{ data: supplier }, { data: product }, { data: contact }] = await Promise.all([
    supabase.from('suppliers').select('id, company_name, email, status').eq('id', input.supplierId).maybeSingle(),
    input.productId ? supabase.from('products').select('name_he').eq('id', input.productId).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from('carpenters').select('email, email_verified_at').eq('id', carpenter.id).maybeSingle(),
  ])

  // Only a supplier carpenters can buy from can be asked
  if (!supplier || supplier.status !== 'approved') return { ok: false, status: 404, error: 'הספק לא זמין' }

  const question = input.question.trim().slice(0, 1000)
  const { data: logged, error: logError } = await supabase
    .from('supplier_contact_requests')
    .insert({
      carpenter_id: carpenter.id,
      supplier_id: supplier.id,
      action_type: input.action,
      message: question,
      product_id: input.productId || null,
    })
    .select('id')
    .single()
  if (logError) {
    console.error('Failed to log contact request:', logError)
    return { ok: false, status: 500, error: 'Internal server error' }
  }

  const thread = await startThread(
    { side: 'carpenter', id: carpenter.id },
    { supplierId: supplier.id, productId: input.productId || null, contactRequestId: logged.id, body: question, notify: false }
  ).catch((err) => {
    console.error('Contact supplier: thread not opened', err)
    return null
  })
  const threadId = thread?.ok ? thread.threadId : null

  // The question is saved and shows in the supplier console and under its
  // bell; the email goes through the outbox, which retries it.
  // A reply goes to the carpenter only once they have proved the address
  const carpenterEmail = contact?.email_verified_at ? contact.email : null
  const productName = product?.name_he ?? input.about ?? null
  const details = {
    carpenterName: carpenter.business_name,
    contactName: carpenter.contact_name,
    phone: carpenter.phone,
    city: carpenter.city,
    carpenterEmail,
    productName,
    question,
    topic: input.topic,
  }
  await notify({
    to: { side: 'supplier', id: supplier.id },
    kind: 'message_new',
    title: `${input.topic ?? 'שאלה'} מ${carpenter.business_name}`,
    body: `${productName ? `${productName} · ` : ''}${question.slice(0, 120)}`,
    link: threadId ? `/supplier/messages/${threadId}` : '/supplier?tab=orders',
    threadId,
    email: supplier.email
      ? {
          to: supplier.email,
          subject: supplierQuestionSubject(details),
          html: supplierQuestionHtml(details),
          isTest: isTestName(carpenter.business_name, supplier.company_name),
          replyTo: carpenterEmail,
        }
      : null,
  })
  return { ok: true, emailed: Boolean(supplier.email), threadId }
}
