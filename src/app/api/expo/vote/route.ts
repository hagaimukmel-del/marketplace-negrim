import { NextResponse } from 'next/server'
import { parseVote } from '@/lib/expo-survey'
import { saveVote } from '@/lib/expo-survey-server'
import { guardExpoRequest } from '../guard'

/**
 * A vote in the exhibition demand check, or the optional details after it
 * (reasons, interests, contact). Public and anonymous: no account, no login.
 * One row per visitor and audience, so voting again updates instead of adding.
 * Contact details never come back in the response.
 */
export async function POST(request: Request) {
  const guard = await guardExpoRequest(request, 'vote')
  if ('response' in guard) return guard.response

  const parsed = parseVote(guard.body)
  if (!parsed.ok) {
    // A bot is told it worked, so it has no reason to try another way.
    if (parsed.bot) return NextResponse.json({ ok: true })
    return NextResponse.json({ error: parsed.error }, { status: 400 })
  }

  const result = await saveVote(parsed.value, { ipHash: guard.hash, isTest: guard.isTest })
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 503 })
  return NextResponse.json({ ok: true })
}
