import { notFound } from 'next/navigation'
import { expoExhibitorsViewer } from '@/lib/expo-exhibit-server'
import { landingRef } from '@/lib/landing-ref'
import { expoMetadata } from '../page-meta'
import ExhibitForm from './ExhibitForm'

export const dynamic = 'force-dynamic'

export const metadata = expoMetadata(
  'הרשמה כמציגים בתערוכת הנגרות',
  'לספקים שרוצים להציג בתערוכה בלבד, בלי להצטרף לקטלוג האתר: לוגו, קטלוגים, תמונות, סרטון ופרטי קשר.'
)

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/**
 * Sign-up for companies that exhibit in the exhibition only (owner, 2026-12-17).
 * Closed (404) until EXPO_EXHIBITORS_OPEN, except to the operator.
 */
export default async function Page({ searchParams }: PageProps) {
  const viewer = await expoExhibitorsViewer()
  if (!viewer.visible) notFound()
  return <ExhibitForm source={landingRef(await searchParams)} preview={viewer.preview} />
}
