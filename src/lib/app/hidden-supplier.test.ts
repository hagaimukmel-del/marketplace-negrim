import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * A supplier marked "hidden from site" takes part in the exhibition but must
 * not appear anywhere a carpentry browses. Every such screen reads through
 * loadProducts() (catalogue, search, the agent, the supplier list and pages,
 * reorder) or loadOfferPage() (the campaign page), so the filter lives there.
 */

const state = vi.hoisted(() => ({ calls: [] as { table: string; method: string; args: unknown[] }[] }))

function query(table: string): unknown {
  const target = {
    then(resolve: (value: { data: unknown[]; error: null; count: number }) => unknown) {
      return Promise.resolve({ data: [], error: null, count: 0 }).then(resolve)
    },
  }
  const proxy: unknown = new Proxy(target, {
    get(t, prop) {
      if (prop === 'then') return t.then
      return (...args: unknown[]) => {
        state.calls.push({ table, method: String(prop), args })
        return proxy
      }
    },
  })
  return proxy
}

vi.mock('@/lib/supabase-admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => query(table),
    rpc: () => query('rpc'),
  }),
}))

const HIDDEN = ['supplier_offers.suppliers.hidden_from_site', false]

function productQueriesFilterHidden(): { productQueries: number; filtered: number } {
  const productEqs = state.calls.filter((call) => call.table === 'products' && call.method === 'eq')
  const statusFilters = productEqs.filter((call) => call.args[0] === 'supplier_offers.suppliers.status')
  const hiddenFilters = productEqs.filter((call) => JSON.stringify(call.args) === JSON.stringify(HIDDEN))
  return { productQueries: statusFilters.length, filtered: hiddenFilters.length }
}

beforeEach(() => {
  state.calls = []
})

describe('hidden supplier stays off the site', () => {
  it('loadProducts filters it out', async () => {
    const { loadProducts } = await import('./catalog-server')
    await loadProducts({ showPrices: true })
    const { productQueries, filtered } = productQueriesFilterHidden()
    expect(productQueries).toBeGreaterThan(0)
    expect(filtered).toBe(productQueries)
  })

  it('the campaign page filters it out', async () => {
    const { loadOfferPage } = await import('../offer')
    await loadOfferPage('0'.repeat(32)).catch(() => null)
    const { productQueries, filtered } = productQueriesFilterHidden()
    expect(filtered).toBe(productQueries)
  })
})
