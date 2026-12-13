import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const state = vi.hoisted(() => ({ visible: true, admin: false, allowed: true, saves: [] as unknown[] }))

vi.mock('@/lib/expo-survey-server', () => ({
  expoSurveyViewer: async () => ({ visible: state.visible, preview: false, admin: state.admin }),
  ipHash: () => 'hash',
  withinLimit: async () => state.allowed,
  saveVote: async (input: unknown, meta: unknown) => {
    state.saves.push({ input, meta })
    return { ok: true, updated: false }
  },
}))

const { POST } = await import('./route')

const VID = '3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90'
const vote = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request('http://localhost/api/expo/vote', { method: 'POST', headers: { host: 'localhost', ...headers }, body: JSON.stringify(body) }))
const good = { visitorId: VID, audience: 'carpenter', answer: 'maybe', page: 'landing', elapsed: 4000 }

beforeEach(() => {
  state.visible = true
  state.admin = false
  state.allowed = true
  state.saves = []
})

describe('POST /api/expo/vote', () => {
  it('is closed (404) while the switch is off', async () => {
    state.visible = false
    expect((await vote(good)).status).toBe(404)
    expect(state.saves).toHaveLength(0)
  })

  it('saves an anonymous vote and never returns contact details', async () => {
    const response = await vote({ ...good, contact: '0501234567', consent: true })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(state.saves).toHaveLength(1)
  })

  it('marks the operator’s own votes as tests', async () => {
    state.admin = true
    await vote(good)
    expect(state.saves[0]).toMatchObject({ meta: { isTest: true } })
  })

  it('answers a bot with ok and saves nothing', async () => {
    expect((await vote({ ...good, website: 'spam' })).status).toBe(200)
    expect(state.saves).toHaveLength(0)
  })

  it('refuses another origin, a flood, and a bad body', async () => {
    expect((await vote(good, { origin: 'https://evil.example' })).status).toBe(403)
    state.allowed = false
    expect((await vote(good)).status).toBe(429)
    state.allowed = true
    expect((await vote({ ...good, answer: 'sure' })).status).toBe(400)
    expect(state.saves).toHaveLength(0)
  })
})
