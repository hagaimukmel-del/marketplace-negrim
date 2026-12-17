import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const state = vi.hoisted(() => ({ admin: true, saved: [] as boolean[], fail: false }))

vi.mock('@/lib/admin-auth', () => ({ isAdmin: async () => state.admin }))
vi.mock('@/lib/expo-server', () => ({
  setExpoDoor: async (open: boolean) => {
    if (state.fail) return { ok: false, error: 'db down' }
    state.saved.push(open)
    return { ok: true }
  },
}))

import { POST } from './route'

function request(body: unknown): NextRequest {
  return new Request('https://example.test/api/admin/expo/door', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as unknown as NextRequest
}

beforeEach(() => {
  state.admin = true
  state.saved = []
  state.fail = false
})

describe('the exhibition door switch', () => {
  it('is for the operator only', async () => {
    state.admin = false
    const response = await POST(request({ open: true }))
    expect(response.status).toBe(401)
    expect(state.saved).toEqual([])
  })

  it('opens and closes the door', async () => {
    expect((await POST(request({ open: true }))).status).toBe(200)
    expect((await POST(request({ open: false }))).status).toBe(200)
    expect(state.saved).toEqual([true, false])
  })

  it('refuses anything but a yes or no', async () => {
    expect((await POST(request({ open: 'true' }))).status).toBe(400)
    expect((await POST(request('not json'))).status).toBe(400)
    expect(state.saved).toEqual([])
  })

  it('reports a failed save', async () => {
    state.fail = true
    expect((await POST(request({ open: true }))).status).toBe(500)
  })
})
