import { NextResponse } from 'next/server'
import { cleanUtm, isAnswer, isAudience, isClientEvent, isSurveyPage, isVisitorId } from '@/lib/expo-survey'
import { recordEvent } from '@/lib/expo-survey-server'
import { guardExpoRequest } from '../guard'

/**
 * A measurement event from the exhibition pages (a view, a question opened, an
 * interest ticked). Only the closed list the browser may send; votes and
 * contact are recorded by the vote endpoint itself. Never a name, phone or
 * email: detail is a short key such as a question number.
 */
export async function POST(request: Request) {
  const guard = await guardExpoRequest(request, 'event')
  if ('response' in guard) return guard.response

  const input = (guard.body && typeof guard.body === 'object' ? guard.body : {}) as Record<string, unknown>
  if (!isVisitorId(input.visitorId) || !isClientEvent(input.event)) {
    return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
  }
  const detail = typeof input.detail === 'string' && /^[a-z0-9_.-]{1,40}$/i.test(input.detail) ? input.detail : null

  await recordEvent({
    visitorId: input.visitorId,
    event: input.event,
    audience: isAudience(input.audience) ? input.audience : null,
    page: isSurveyPage(input.page) ? input.page : null,
    answer: isAnswer(input.answer) ? input.answer : null,
    detail,
    utm: cleanUtm(input.utm),
    isTest: guard.isTest,
    ipHash: guard.hash,
  })
  return NextResponse.json({ ok: true })
}
