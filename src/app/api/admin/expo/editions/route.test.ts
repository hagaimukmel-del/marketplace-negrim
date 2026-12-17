import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const state = vi.hoisted(() => ({
  admin: true,
  inserted: [] as unknown[],
  updated: [] as unknown[],
  conflict: false,
}))

vi.mock('@/lib/admin-auth', () => ({ isAdmin: async () => state.admin }))
vi.mock('@/lib/supabase-admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      insert: (row: unknown) => ({
        select: () => ({
          single: async () => {
            if (state.conflict) return { data: null, error: { code: '23505' } }
            state.inserted.push(row)
            return { data: { id: 'e1' }, error: null }
          },
        }),
      }),
      update: (row: unknown) => ({
        eq: (_column: string, id: string) => ({
          select: async () => {
            if (id !== 'e1') return { data: [], error: null }
            state.updated.push(row)
            return { data: [{ id }], error: null }
          },
        }),
      }),
    }),
  }),
}))

import { PATCH, POST } from './route'

function request(method: string, body: unknown): NextRequest {
  return new Request('https://example.test/api/admin/expo/editions', {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }) as unknown as NextRequest
}

const FIRST = { number: 1, theme: 'חזרת התערוכות לישראל', opens_date: '2027-01-26', opens_time: '09:00', closes_date: '2027-01-28', closes_time: '21:00' }

beforeEach(() => {
  state.admin = true
  state.inserted = []
  state.updated = []
  state.conflict = false
})

describe('exhibition editions (admin)', () => {
  it('is for the operator only', async () => {
    state.admin = false
    expect((await POST(request('POST', FIRST))).status).toBe(401)
    expect((await PATCH(request('PATCH', { ...FIRST, id: 'e1' }))).status).toBe(401)
    expect(state.inserted).toEqual([])
  })

  it('creates the first edition in Israeli time', async () => {
    const response = await POST(request('POST', FIRST))
    expect(response.status).toBe(200)
    expect(state.inserted).toEqual([
      expect.objectContaining({ number: 1, opens_at: '2027-01-26T07:00:00.000Z', closes_at: '2027-01-28T19:00:00.000Z' }),
    ])
  })

  it('refuses a duplicate number and bad dates', async () => {
    expect((await POST(request('POST', { ...FIRST, closes_date: '2027-01-20' }))).status).toBe(400)
    state.conflict = true
    expect((await POST(request('POST', FIRST))).status).toBe(409)
  })

  it('edits an existing edition and 404s an unknown one', async () => {
    expect((await PATCH(request('PATCH', { ...FIRST, id: 'e1', closes_time: '20:00' }))).status).toBe(200)
    expect(state.updated).toEqual([expect.objectContaining({ closes_at: '2027-01-28T18:00:00.000Z' })])
    expect((await PATCH(request('PATCH', { ...FIRST, id: 'nope' }))).status).toBe(404)
    expect((await PATCH(request('PATCH', FIRST))).status).toBe(400)
  })
})
