import { notFound } from 'next/navigation'
import { utmFromParams } from '@/lib/expo-survey'
import { expoSurveyViewer } from '@/lib/expo-survey-server'
import ExpoLanding from '../ExpoLanding'
import { LANDING } from '../content'
import { expoMetadata } from '../page-meta'

export const dynamic = 'force-dynamic'

export const metadata = expoMetadata(LANDING.carpenter.title, LANDING.carpenter.hero)

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/** Demand check for the exhibition, carpenters' landing page. Closed (404) until EXPO_SURVEY_OPEN, except to the operator. */
export default async function Page({ searchParams }: PageProps) {
  const viewer = await expoSurveyViewer()
  if (!viewer.visible) notFound()
  return <ExpoLanding audience="carpenter" utm={utmFromParams(await searchParams)} preview={viewer.preview} />
}
