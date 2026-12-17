import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ result: { data: null as unknown, error: null as unknown } }))

vi.mock('@/lib/supabase-admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => state.result,
      }
      return chain
    },
  }),
}))

import { expoDoorOpen } from './expo-server'

beforeEach(() => {
  state.result = { data: null, error: null }
})

describe('the exhibition door', () => {
  it('is open only when the switch says so', async () => {
    state.result = { data: { is_on: true }, error: null }
    expect(await expoDoorOpen()).toBe(true)
    state.result = { data: { is_on: false }, error: null }
    expect(await expoDoorOpen()).toBe(false)
  })

  it('stays closed when the switch is missing or cannot be read', async () => {
    expect(await expoDoorOpen()).toBe(false)
    state.result = { data: null, error: { message: 'relation "site_switches" does not exist' } }
    expect(await expoDoorOpen()).toBe(false)
  })
})
