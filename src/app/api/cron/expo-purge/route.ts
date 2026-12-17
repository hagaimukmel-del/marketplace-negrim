import { NextRequest, NextResponse } from 'next/server'
import { isCronRequest } from '@/lib/cron-auth'
import { runExpoPurge } from '@/lib/expo-purge'

/**
 * GET /api/cron/expo-purge — once a day (vercel.json). Mails a supplier a week
 * before its stand files are deleted, and deletes them 6 months after the
 * edition closed (lib/expo-purge.ts). Needs the cron secret.
 */
export async function GET(request: NextRequest) {
  if (!isCronRequest(request)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const result = await runExpoPurge(new Date())
  return NextResponse.json({ ok: true, ...result })
}
