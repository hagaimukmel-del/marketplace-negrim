import { NextResponse } from 'next/server'
import { getSessionSupplier, type SessionSupplier } from '@/lib/supplier-auth'
import { refuseAdminWriteFor } from '@/lib/admin-scope'
import { loadCurrentEdition, type ExpoEdition } from '@/lib/expo-stand'

export type ExpoContext = { supplier: SessionSupplier; edition: ExpoEdition } | { error: NextResponse }

/**
 * Who is editing which stand: the supplier behind the session, in the edition
 * that has not closed yet. A stand cannot be changed once its edition closed.
 */
export async function expoWriteContext(): Promise<ExpoContext> {
  const supplier = await getSessionSupplier()
  if (!supplier) return { error: NextResponse.json({ error: 'צריך להיות מחובר' }, { status: 401 }) }
  const refused = await refuseAdminWriteFor(supplier)
  if (refused) return { error: refused }
  const edition = await loadCurrentEdition()
  if (!edition) return { error: NextResponse.json({ error: 'אין כרגע מהדורה פתוחה להכנה' }, { status: 409 }) }
  return { supplier, edition }
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json()
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** Trimmed text up to `max` characters, null when empty; undefined when the field is absent. */
export function optionalText(body: Record<string, unknown>, key: string, max: number): string | null | undefined | false {
  if (!(key in body)) return undefined
  const value = body[key]
  if (value === null) return null
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.length > max ? false : trimmed
}
