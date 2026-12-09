import 'server-only'

import { NextResponse } from 'next/server'
import { expoSurveyViewer, ipHash, withinLimit } from '@/lib/expo-survey-server'

const MAX_BODY = 8_000

/**
 * The checks both public exhibition-survey endpoints share: the switch (closed
 * means 404, except for the operator's preview), same-origin, a small body,
 * and the flood limit. Returns the parsed body and what the save needs, or the
 * response to send instead.
 */
export async function guardExpoRequest(
  request: Request,
  kind: 'vote' | 'event'
): Promise<{ body: unknown; hash: string; isTest: boolean } | { response: NextResponse }> {
  const viewer = await expoSurveyViewer()
  if (!viewer.visible) return { response: NextResponse.json({ error: 'Not found' }, { status: 404 }) }

  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) return { response: NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 403 }) }
    } catch {
      return { response: NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 403 }) }
    }
  }

  const raw = await request.text().catch(() => '')
  if (!raw || raw.length > MAX_BODY) return { response: NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 }) }
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return { response: NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 }) }
  }

  const hash = ipHash(request)
  if (!(await withinLimit(kind, hash))) {
    return { response: NextResponse.json({ error: 'יותר מדי בקשות. נסו שוב בעוד כמה דקות.' }, { status: 429 }) }
  }
  // The operator's own visits are saved as tests and left out of every count.
  return { body, hash, isTest: viewer.admin }
}

