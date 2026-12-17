import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase-admin', () => ({ getSupabaseAdmin: () => ({}) }))

import { mediaKindOf, mediaPath, ownsMediaPath, pathKind } from './expo-stand'

const EDITION = '11111111-1111-4111-8111-111111111111'
const SUPPLIER = '22222222-2222-4222-8222-222222222222'
const OTHER = '33333333-3333-4333-8333-333333333333'

describe('expo media paths', () => {
  it('issues a path under the edition and the supplier', () => {
    const path = mediaPath(EDITION, SUPPLIER, 'image/webp')
    expect(path).toMatch(new RegExp(`^${EDITION}/${SUPPLIER}/[0-9a-f-]{36}\\.webp$`))
    expect(ownsMediaPath(path!, EDITION, SUPPLIER)).toBe(true)
  })

  it('refuses a type the bucket does not take', () => {
    expect(mediaPath(EDITION, SUPPLIER, 'image/gif')).toBeNull()
  })

  it('does not let one supplier commit another supplier\'s file', () => {
    const path = mediaPath(EDITION, OTHER, 'video/mp4')!
    expect(ownsMediaPath(path, EDITION, SUPPLIER)).toBe(false)
  })

  it('refuses paths that climb out or carry another name', () => {
    expect(ownsMediaPath(`${EDITION}/${SUPPLIER}/../${OTHER}/x.jpg`, EDITION, SUPPLIER)).toBe(false)
    expect(ownsMediaPath(`${EDITION}/${SUPPLIER}/logo.jpg`, EDITION, SUPPLIER)).toBe(false)
    expect(ownsMediaPath(`${EDITION}/${SUPPLIER}/${EDITION}.svg`, EDITION, SUPPLIER)).toBe(false)
  })

  it('tells images from videos', () => {
    expect(mediaKindOf('image/png')).toBe('image')
    expect(mediaKindOf('video/quicktime')).toBe('video')
    expect(mediaKindOf('text/html')).toBeNull()
  })

  it('reads the kind back from the issued path', () => {
    expect(pathKind(mediaPath(EDITION, SUPPLIER, 'image/jpeg')!)).toBe('image')
    expect(pathKind(mediaPath(EDITION, SUPPLIER, 'video/webm')!)).toBe('video')
    expect(pathKind(mediaPath(EDITION, SUPPLIER, 'application/pdf')!)).toBe('catalog')
    expect(pathKind('a/b/c.svg')).toBeNull()
  })
})
