import 'server-only'

import { isAdmin } from './admin-auth'

/**
 * The exhibitors' sign-up (/expo/exhibit, owner 2026-12-17): a company joins
 * the exhibition only, without joining the marketplace.
 *
 * Its own switch, EXPO_EXHIBITORS_OPEN, apart from the survey's: the survey
 * asks whether to hold the exhibition, this page signs up the companies that
 * will show in it. While it is off the page and its endpoint answer 404,
 * except to the operator, who previews the page (his own submissions are real
 * rows; name a test company with "ניסיון" to keep its mail in the test inbox).
 */
export function expoExhibitorsOpen(): boolean {
  return process.env.EXPO_EXHIBITORS_OPEN === 'true'
}

export async function expoExhibitorsViewer(): Promise<{ visible: boolean; preview: boolean }> {
  const open = expoExhibitorsOpen()
  if (open) return { visible: true, preview: false }
  const admin = await isAdmin()
  return { visible: admin, preview: admin }
}
