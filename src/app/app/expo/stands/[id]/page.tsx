import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { after } from 'next/server'
import { EXPO_TITLE } from '@/lib/expo'
import { loadStandView, recordStandEvent } from '@/lib/expo-visit'
import StandView from './StandView'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: `ביתן · ${EXPO_TITLE}`, robots: { index: false } }

/**
 * One supplier's stand in the exhibition (owner, 2026-12-13). Open to a
 * signed-in carpentry while the door is open and the stand is ready; the
 * operator and the stand's own supplier get a preview at any time; anyone else
 * gets a 404. The rules are in lib/expo-visit.ts.
 */
export default async function StandPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const loaded = await loadStandView(id)
  if (!loaded) notFound()
  const { view, visit } = loaded

  if (visit && !(await headers()).has('next-router-prefetch')) {
    after(() => recordStandEvent(visit, 'stand_view').catch(() => undefined))
  }
  return <StandView stand={view} />
}
