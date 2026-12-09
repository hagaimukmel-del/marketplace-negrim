import type { Metadata } from 'next'

/** The demand-check pages stay out of search results: they are reached through campaign links. */
export function expoMetadata(title: string, description: string): Metadata {
  return { title, description, robots: { index: false, follow: false } }
}
