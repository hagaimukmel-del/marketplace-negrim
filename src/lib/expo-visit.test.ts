import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

/**
 * Who may open a stand, what each press writes, and above all what the
 * supplier learns: nothing from a view, a click or a save; the carpentry's
 * details from a quote or an email request.
 */

type Row = Record<string, unknown>

const STAND = '11111111-1111-4111-8111-111111111111'
const EDITION = '22222222-2222-4222-8222-222222222222'
const SUPPLIER = '33333333-3333-4333-8333-333333333333'
const ITEM = '44444444-4444-4444-8444-444444444444'
const OTHER_ITEM = '55555555-5555-4555-8555-555555555555'
const CARPENTER = '66666666-6666-4666-8666-666666666666'

const state = vi.hoisted(() => ({
  open: true,
  admin: false,
  carpenter: true,
  supplierId: null as string | null,
  tables: {} as Record<string, Record<string, unknown>[]>,
  questions: [] as Record<string, unknown>[],
  emails: [] as Record<string, unknown>[],
}))

/** Just enough of the query builder: filters on plain columns, insert and delete. */
function from(table: string) {
  const filters: ((row: Row) => boolean)[] = []
  let action: 'select' | 'delete' = 'select'
  let result: { data: unknown; error: unknown } | null = null
  const rows = () => (state.tables[table] ??= [])
  const run = () => {
    if (result) return result
    const hit = rows().filter((row) => filters.every((keep) => keep(row)))
    if (action === 'delete') state.tables[table] = rows().filter((row) => !hit.includes(row))
    return { data: hit, error: null }
  }
  const query = {
    select: () => query,
    order: () => query,
    limit: () => query,
    gte: () => query,
    eq: (column: string, value: unknown) => (filters.push((row) => row[column] === value), query),
    is: (column: string, value: unknown) => (filters.push((row) => (row[column] ?? null) === value), query),
    not: (column: string, _is: string, value: unknown) => (filters.push((row) => (row[column] ?? null) !== value), query),
    in: (column: string, values: unknown[]) => (filters.push((row) => values.includes(row[column])), query),
    delete: () => ((action = 'delete'), query),
    insert: (row: Row) => {
      const clash = table === 'expo_saves' && rows().some((r) => r.carpenter_id === row.carpenter_id && r.stand_id === row.stand_id && r.item_id === row.item_id)
      if (!clash) rows().push(row)
      result = { data: [row], error: clash ? { code: '23505' } : null }
      return query
    },
    maybeSingle: async () => ({ data: (run().data as Row[])[0] ?? null, error: null }),
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(run()).then(resolve),
  }
  return query
}

vi.mock('@/lib/supabase-admin', () => ({
  getSupabaseAdmin: () => ({ from, storage: { from: () => ({ getPublicUrl: (path: string) => ({ data: { publicUrl: `https://files.test/${path}` } }) }) } }),
}))
vi.mock('@/lib/admin-auth', () => ({ isAdmin: async () => state.admin }))
vi.mock('@/lib/supplier-auth', () => ({ getSupplierId: async () => state.supplierId }))
vi.mock('@/lib/expo-server', () => ({ expoDoorOpen: async () => state.open }))
vi.mock('@/lib/carpenter-auth', () => ({
  getSessionCarpenter: async () => (state.carpenter ? { id: CARPENTER, business_name: 'נגריית ניסיון', contact_name: 'דנה', phone: '501234567', city: 'חולון' } : null),
}))
vi.mock('@/lib/price-mode', () => ({ priceModeOf: async () => 'quote' }))
vi.mock('@/lib/special-price', () => ({ loadThresholds: async () => new Map() }))
vi.mock('@/lib/rate-limit-shared', () => ({ sharedLimitReached: async () => false }))
vi.mock('@/lib/supplier-question-server', () => ({
  sendSupplierQuestion: async (_carpenter: unknown, input: Record<string, unknown>) => {
    state.questions.push(input)
    return { ok: true, emailed: true, threadId: 't1' }
  },
}))
vi.mock('@/lib/outbox', () => ({ queueEmail: async (email: Record<string, unknown>) => state.emails.push(email) > 0 }))

import { listStands, loadStandView } from './expo-visit'
import { POST as event } from '@/app/api/app/expo/stands/[id]/event/route'
import { POST as request } from '@/app/api/app/expo/stands/[id]/request/route'
import { POST as save } from '@/app/api/app/expo/stands/[id]/save/route'

const call = (route: (r: NextRequest, c: { params: Promise<{ id: string }> }) => Promise<Response>, body: unknown, id = STAND) =>
  route(new Request('https://example.test/', { method: 'POST', body: JSON.stringify(body) }) as unknown as NextRequest, { params: Promise.resolve({ id }) })

beforeEach(() => {
  const day = 24 * 60 * 60 * 1000
  Object.assign(state, { open: true, admin: false, carpenter: true, supplierId: null, questions: [], emails: [] })
  state.tables = {
    expo_stands: [
      {
        id: STAND,
        edition_id: EDITION,
        supplier_id: SUPPLIER,
        hall_no: 2,
        booth_no: 7,
        tagline: 'פרזול חכם',
        hero_media_id: null,
        offer_text: null,
        external_url: null,
        opted_out: false,
        ready_at: '2026-12-13T00:00:00Z',
        expo_editions: { id: EDITION, number: 1, title: 'ת', theme: null, opens_at: new Date(Date.now() - day).toISOString(), closes_at: new Date(Date.now() + day).toISOString() },
        suppliers: { id: SUPPLIER, company_name: 'ספק ניסיון', email: 'private@example.test', city: 'חולון', logo_url: 'https://files.test/logo.png', sells_note: 'פרזול', status: 'approved' },
      },
    ],
    expo_items: [
      { id: ITEM, edition_id: EDITION, supplier_id: SUPPLIER, product_id: null, title_he: 'ציר נסתר', what_new: 'חדש', explainer: null, sort_order: 0, products: null },
      { id: OTHER_ITEM, edition_id: EDITION, supplier_id: 'another', product_id: null, title_he: 'של ספק אחר', sort_order: 0, products: null },
    ],
    expo_media: [{ id: 'm1', edition_id: EDITION, supplier_id: SUPPLIER, item_id: null, kind: 'catalog', storage_path: 'a.pdf', title: 'קטלוג צירים', duration_seconds: null }],
    carpenters: [{ id: CARPENTER, email: 'shop@example.test', email_verified_at: '2026-01-01' }],
    suppliers: [],
  }
})

describe('who may open a stand', () => {
  it('a signed-in carpentry, while the door is open and the stand is ready', async () => {
    const loaded = await loadStandView(STAND)
    expect(loaded?.view).toMatchObject({ mode: 'visitor', booth: 'אולם 2 · ביתן 7', live: true, saved: false })
    expect(loaded?.view.items.map((item) => item.title)).toEqual(['ציר נסתר'])
    expect(loaded?.view.catalogs).toEqual([{ id: 'm1', title: 'קטלוג צירים', url: 'https://files.test/a.pdf' }])
  })

  it.each([
    ['a guest', () => (state.carpenter = false)],
    ['another supplier', () => ((state.carpenter = false), (state.supplierId = 'another'))],
    ['anyone while the door is closed', () => (state.open = false)],
    ['anyone before the stand is ready', () => (state.tables.expo_stands[0].ready_at = null)],
    ['anyone after the supplier stepped out', () => (state.tables.expo_stands[0].opted_out = true)],
    ['anyone when the supplier is no longer approved', () => ((state.tables.expo_stands[0].suppliers as Row).status = 'rejected')],
    ['anyone after the edition closed', () => ((state.tables.expo_stands[0].expo_editions as Row).closes_at = '2026-01-01T00:00:00Z')],
  ])('not %s, and nothing can be written', async (_who, arrange) => {
    arrange()
    expect(await loadStandView(STAND)).toBeNull()
    expect((await call(event, { kind: 'whatsapp' })).status).toBe(404)
    expect((await call(save, { on: true })).status).toBe(404)
    expect((await call(request, { kind: 'quote' })).status).toBe(404)
    expect(state.tables.expo_events ?? []).toEqual([])
    expect(state.questions).toEqual([])
  })

  it('refuses an address that is not a stand', async () => {
    expect(await loadStandView('1 or 1=1')).toBeNull()
  })

  it('the operator and the own supplier get a preview, which cannot send', async () => {
    state.carpenter = false
    state.open = false
    state.admin = true
    expect((await loadStandView(STAND))?.view.mode).toBe('preview')
    state.admin = false
    state.supplierId = SUPPLIER
    expect((await loadStandView(STAND))?.view.mode).toBe('preview')
    expect((await call(request, { kind: 'quote' })).status).toBe(404)
  })

  it("never sends the supplier's sign-in email to the page", async () => {
    expect(JSON.stringify((await loadStandView(STAND))?.view)).not.toContain('private@example.test')
  })
})

describe('what the supplier learns', () => {
  it('nothing from a press: it is only counted, with who and where taken from the session', async () => {
    expect((await call(event, { kind: 'whatsapp', supplier_id: 'forged', carpenter_id: 'forged' })).status).toBe(200)
    expect(state.tables.expo_events).toMatchObject([{ kind: 'whatsapp', supplier_id: SUPPLIER, carpenter_id: CARPENTER, item_id: null }])
    expect(state.questions).toEqual([])
  })

  it('takes neither an unknown press nor another stand\'s item', async () => {
    expect((await call(event, { kind: 'email_me' })).status).toBe(400)
    expect((await call(event, { kind: 'item_view', itemId: OTHER_ITEM })).status).toBe(404)
    expect((await call(save, { on: true, itemId: OTHER_ITEM })).status).toBe(404)
  })

  it('nothing from a save, which is kept once and can be taken back', async () => {
    await call(save, { on: true })
    await call(save, { on: true })
    await call(save, { on: true, itemId: ITEM })
    expect(state.tables.expo_saves).toHaveLength(2)
    expect((state.tables.expo_events as Row[]).filter((row) => row.kind === 'save')).toHaveLength(2)
    expect((await loadStandView(STAND))?.view).toMatchObject({ saved: true, items: [{ saved: true }] })
    await call(save, { on: false })
    expect(state.tables.expo_saves).toMatchObject([{ item_id: ITEM }])
    expect(state.questions).toEqual([])
    expect(state.emails).toEqual([])
  })

  it('who asks, from a quote request', async () => {
    expect((await call(request, { kind: 'quote', itemId: ITEM, note: '20 יחידות' })).status).toBe(201)
    expect(state.questions).toHaveLength(1)
    expect(state.questions[0]).toMatchObject({ supplierId: SUPPLIER, about: 'ציר נסתר' })
    expect(state.questions[0].question).toContain('20 יחידות')
    expect(state.emails).toEqual([])
    expect(state.tables.expo_events).toMatchObject([{ kind: 'quote_request', item_id: ITEM }])
  })

  it('who asks, from "send me by email", which goes once to the proven address', async () => {
    expect((await call(request, { kind: 'email' })).status).toBe(201)
    expect((await (await call(request, { kind: 'email' })).json()).existing).toBe(true)
    expect(state.questions).toHaveLength(1)
    expect(state.emails).toHaveLength(1)
    expect(state.emails[0]).toMatchObject({ to: 'shop@example.test', isTest: true })
    expect(state.emails[0].html).toContain('קטלוג צירים')
  })

  it('nothing when the address is not proven yet', async () => {
    state.tables.carpenters[0].email_verified_at = null
    const response = await call(request, { kind: 'email' })
    expect(response.status).toBe(409)
    expect((await response.json()).code).toBe('verify_email')
    expect(state.questions).toEqual([])
    expect(state.emails).toEqual([])
  })
})

describe('the list of stands', () => {
  it('shows ready stands with their place, and marks what this carpentry saved', async () => {
    Object.assign(state.tables.expo_stands[0], { 'suppliers.status': 'approved' })
    state.tables.expo_stands.push({ ...state.tables.expo_stands[0], id: 'waiting', ready_at: null })
    await call(save, { on: true })
    expect(await listStands(EDITION, CARPENTER)).toEqual([
      { id: STAND, name: 'ספק ניסיון', logoUrl: 'https://files.test/logo.png', tagline: 'פרזול חכם', hallNo: 2, boothNo: 7, saved: true },
    ])
  })
})
