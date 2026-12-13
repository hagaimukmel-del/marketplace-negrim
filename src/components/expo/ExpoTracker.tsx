'use client'

import { useEffect } from 'react'
import type { Audience, SurveyPage, Utm } from '@/lib/expo-survey'
import { rememberUtm, track } from './expo-client'

/** Records the page view once, with the visitor's first source. Renders nothing. */
export default function ExpoTracker({ audience, page, utm }: { audience: Audience; page: SurveyPage; utm: Utm }) {
  useEffect(() => {
    track(page === 'about' ? 'expo_about_view' : 'expo_landing_view', { audience, page, utm: rememberUtm(utm) })
  }, [audience, page, utm])
  return null
}
