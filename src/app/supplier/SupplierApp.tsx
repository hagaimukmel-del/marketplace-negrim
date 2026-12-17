'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { DoorOpen, Truck, Package, Building2, Handshake, FileText, CheckCircle2, Circle, ChevronLeft, TrendingUp, Megaphone } from 'lucide-react'
import OrdersTab from './tabs/OrdersTab'
import ProductsTab from './tabs/ProductsTab'
import BusinessTab from './tabs/BusinessTab'
import TermsTab from './tabs/TermsTab'
import SalesTab from './tabs/SalesTab'
import ExposurePanel from './ExposurePanel'
import type { Exposure, ExposureMonth } from '@/lib/exposure'
import PromoTab from './tabs/PromoTab'
import UploadDocuments from './UploadDocuments'
import type { Sales } from './sales'
import type { CatalogPick, CategoryOption, DeletedProduct, ProductItem, SupplierDocs, SupplierOrder, SupplierProfile, SupplierPromo, SupplierQuestion, SupplierQuotes, Tab } from './types'

export type Notify = (text: string, kind?: 'ok' | 'error') => void

/** `short` is the label in both tab bars, where seven tabs share the width; `label` is its tooltip. */
const TAB_META: Record<Tab, { label: string; short: string; Icon: typeof Truck }> = {
  orders: { label: 'הזמנות נכנסות', short: 'הזמנות', Icon: Truck },
  products: { label: 'מוצרים', short: 'מוצרים', Icon: Package },
  sales: { label: 'חשיפה ומכירות', short: 'חשיפה', Icon: TrendingUp },
  promo: { label: 'מנוי ופרסום', short: 'פרסום', Icon: Megaphone },
  documents: { label: 'דפים טכניים', short: 'מסמכים', Icon: FileText },
  business: { label: 'פרטי העסק', short: 'העסק', Icon: Building2 },
  terms: { label: 'תנאי סחר', short: 'תנאים', Icon: Handshake },
}

const ORDER: Tab[] = ['orders', 'products', 'sales', 'promo', 'documents', 'business', 'terms']

interface ChecklistItem {
  label: string
  done: boolean
  tab: Tab
}

/**
 * What is still missing before a carpenter sees a complete supplier.
 *
 * Each line jumps to the screen that fixes it, so an empty profile is a short
 * list of taps rather than a page to explore. It disappears once everything is
 * done — a finished checklist is only clutter.
 */
function Checklist({ items, onGo }: { items: ChecklistItem[]; onGo: (tab: Tab) => void }) {
  const done = items.filter((item) => item.done).length
  const percent = Math.round((done / items.length) * 100)

  return (
    <section className="rounded-xl border border-emerald-200 bg-white p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-bold text-stone-900">השלמת הפרופיל</h2>
        <span className="tnum text-base font-semibold text-emerald-800">
          {done} מתוך {items.length}
        </span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
        <div className="h-full rounded-full bg-emerald-600" style={{ width: `${percent}%` }} />
      </div>
      <ul className="mt-3 divide-y divide-stone-100">
        {items.map((item) => (
          <li key={item.label}>
            <button
              type="button"
              onClick={() => onGo(item.tab)}
              disabled={item.done}
              className="flex w-full items-center gap-3 py-2.5 text-start disabled:cursor-default"
            >
              {item.done ? (
                <CheckCircle2 size={19} className="shrink-0 text-emerald-600" />
              ) : (
                <Circle size={19} className="shrink-0 text-stone-300" />
              )}
              <span
                className={`flex-1 text-base ${
                  item.done ? 'text-stone-400 line-through' : 'font-medium text-stone-800'
                }`}
              >
                {item.label}
              </span>
              {!item.done && <ChevronLeft size={16} className="shrink-0 text-stone-400" />}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * The console of a company that signed up for the exhibition only
 * (/expo/exhibit). It sells nothing through the site, so it gets no orders,
 * products, price lists or promotion: the way into its stand, and the
 * business details the stand's sign is made of (logo, "מי אנחנו", contact).
 */
function ExpoOnlyHome({ profile, notify }: { profile: SupplierProfile; notify: Notify }) {
  const steps = [
    { label: 'להעלות לוגו', done: Boolean(profile.logo_url) },
    { label: 'לכתוב "מי אנחנו"', done: Boolean(profile.sells_note?.trim()) },
    { label: 'טלפון ומייל', done: Boolean(profile.phone && profile.email) },
  ]
  return (
    <>
      <div>
        <h1 className="text-xl font-bold text-stone-900">שלום, {profile.company_name}</h1>
        <p className="mt-0.5 text-base text-stone-600">נרשמתם כמציגים בתערוכה בלבד. העסק לא מופיע בקטלוג של האתר.</p>
      </div>

      <Link
        href="/supplier/expo"
        className="flex items-center gap-3 rounded-xl border border-orange-300 bg-orange-50 p-4 hover:bg-orange-100"
      >
        <DoorOpen size={26} className="shrink-0 text-orange-800" />
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-orange-950">הביתן שלי בתערוכה</span>
          <span className="block text-base text-orange-900">מוצרים, תמונות, סרטונים, קטלוגים וקישור לאתר שלכם</span>
        </span>
        <ChevronLeft size={18} className="shrink-0 text-orange-800" />
      </Link>

      {steps.some((step) => !step.done) && (
        <section className="rounded-xl border border-emerald-200 bg-white p-4">
          <h2 className="font-bold text-stone-900">השלט של הביתן</h2>
          <p className="mt-0.5 text-base text-stone-600">השלט לוקח את הפרטים מכאן. בלי לוגו וכמה מילים על העסק הביתן לא מוצג.</p>
          <ul className="mt-2 space-y-1.5">
            {steps.map((step) => (
              <li key={step.label} className="flex items-center gap-2 text-base">
                {step.done ? <CheckCircle2 size={18} className="shrink-0 text-emerald-600" /> : <Circle size={18} className="shrink-0 text-stone-300" />}
                <span className={step.done ? 'text-stone-400 line-through' : 'text-stone-800'}>{step.label}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <BusinessTab profile={profile} notify={notify} />
    </>
  )
}

/**
 * The supplier's workspace: four tabs over data the server already loaded.
 *
 * On a phone the tabs sit in a bar at the bottom, where a thumb reaches them;
 * on a wider screen they sit at the top. The active tab is written to the URL
 * without a navigation, so a reload or a shared link comes back to the same
 * screen and switching never waits on the network.
 */
export default function SupplierApp({
  initialTab,
  profile,
  products,
  deletedProducts,
  orders,
  questions,
  categories,
  catalog,
  sales,
  exposure,
  documents,
  promo,
  quotes,
}: {
  initialTab: Tab
  profile: SupplierProfile
  products: ProductItem[]
  deletedProducts: DeletedProduct[]
  orders: SupplierOrder[]
  questions: SupplierQuestion[]
  categories: CategoryOption[]
  catalog: CatalogPick[]
  sales: Sales
  /** "החשיפה שלך" (PR 4): counts over the last `days` days. */
  exposure: { days: number; counts: Exposure; months: ExposureMonth[] }
  documents: SupplierDocs
  promo: SupplierPromo
  quotes: SupplierQuotes
}) {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [toast, setToast] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const notify: Notify = (text, kind = 'ok') => {
    setToast({ text, kind })
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(null), 3500)
  }

  const go = (next: Tab) => {
    setTab(next)
    window.history.replaceState(null, '', `?tab=${next}`)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const waiting = orders.filter((order) => order.status === 'pending').length
  const openQuotes = quotes.quotes.filter((quote) => quote.state === 'requested').length
  // The badge on "הזמנות": orders to confirm and quote requests to answer.
  const badge = waiting + openQuotes

  const checklist: ChecklistItem[] = [
    { label: 'להעלות לוגו', done: Boolean(profile.logo_url), tab: 'business' },
    {
      label: 'טלפון ומייל לקבלת הזמנות',
      done: Boolean(profile.phone && profile.email),
      tab: 'business',
    },
    { label: 'לבחור תנאי תשלום', done: profile.payment_terms.length > 0, tab: 'terms' },
    ...(profile.delivery_ready
      ? [{ label: 'לסמן לאן אתם מספקים', done: profile.delivery_regions.length > 0, tab: 'terms' as const }]
      : []),
    {
      label: 'מינימום הזמנה וזמן אספקה',
      done: profile.min_order_value_excl_vat != null && profile.default_lead_time_days != null,
      tab: 'terms',
    },
    { label: 'להוסיף מוצר ראשון', done: products.length > 0, tab: 'products' },
    {
      label: 'תמונה לכל מוצר',
      done: products.length > 0 && products.every((product) => product.imageUrl),
      tab: 'products',
    },
  ]
  const incomplete = checklist.some((item) => !item.done)

  if (profile.site.expoOnly) {
    return (
      <div className="space-y-4 pb-6">
        <ExpoOnlyHome profile={profile} notify={notify} />
        {toast && (
          <div
            role="status"
            className={`fixed inset-x-4 bottom-6 z-50 mx-auto max-w-sm rounded-xl px-4 py-3 text-center text-base font-semibold shadow-lg ${
              toast.kind === 'ok' ? 'bg-stone-900 text-white' : 'bg-red-700 text-white'
            }`}
          >
            {toast.text}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4 pb-28 sm:pb-6">
      <div>
        <h1 className="text-xl font-bold text-stone-900">שלום, {profile.company_name}</h1>
        <p className="mt-0.5 text-base text-stone-600">
          {waiting > 0
            ? `${waiting === 1 ? 'הזמנה אחת מחכה' : `${waiting} הזמנות מחכות`} לאישור שלך.`
            : 'אין הזמנות שמחכות לאישור.'}
          {openQuotes > 0 && ` ${openQuotes === 1 ? 'בקשת הצעת מחיר אחת מחכה' : `${openQuotes} בקשות הצעת מחיר מחכות`} לתשובה.`}
        </p>
      </div>

      {incomplete && <Checklist items={checklist} onGo={go} />}

      {/* Wider screens: tabs across the top. */}
      <nav className="hidden gap-1 rounded-xl border border-stone-200 bg-white p-1 sm:flex">
        {ORDER.map((key) => {
          const { label, short, Icon } = TAB_META[key]
          const active = tab === key
          return (
            <button
              key={key}
              type="button"
              onClick={() => go(key)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-base font-semibold transition-colors ${
                active ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              <Icon size={16} />
              <span title={label}>{short}</span>
              {key === 'orders' && badge > 0 && (
                <span
                  className={`tnum rounded-full px-1.5 text-sm font-bold ${
                    active ? 'bg-white text-stone-900' : 'bg-emerald-700 text-white'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      <div>
        {tab === 'orders' && <OrdersTab orders={orders} questions={questions} quotes={quotes} notify={notify} />}
        {tab === 'products' && (
          <ProductsTab products={products} deletedProducts={deletedProducts} categories={categories} catalog={catalog} notify={notify} />
        )}
        {tab === 'sales' && (
          <div className="space-y-4">
            <ExposurePanel exposure={exposure.counts} days={exposure.days} months={exposure.months} />
            <SalesTab sales={sales} />
          </div>
        )}
        {tab === 'promo' && <PromoTab promo={promo} products={products} notify={notify} />}
        {tab === 'documents' && <UploadDocuments products={products} documents={documents} notify={notify} />}
        {tab === 'business' && <BusinessTab profile={profile} notify={notify} />}
        {tab === 'terms' && <TermsTab profile={profile} notify={notify} />}
      </div>

      {/* Phones: a bar at the bottom, where the thumb already is. */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden">
        <div className="grid grid-cols-7">
          {ORDER.map((key) => {
            const { short, Icon } = TAB_META[key]
            const active = tab === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => go(key)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center gap-0.5 py-2.5 text-xs font-semibold ${
                  active ? 'text-emerald-800' : 'text-stone-500'
                }`}
              >
                <Icon size={21} strokeWidth={active ? 2.4 : 1.8} />
                {short}
                {key === 'orders' && badge > 0 && (
                  <span className="tnum absolute top-1 end-[12%] flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-700 px-1 text-xs font-bold text-white">
                    {badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </nav>

      {toast && (
        <div
          role="status"
          className={`fixed inset-x-4 bottom-24 z-50 mx-auto max-w-sm rounded-xl px-4 py-3 text-center text-base font-semibold shadow-lg sm:bottom-6 ${
            toast.kind === 'ok' ? 'bg-stone-900 text-white' : 'bg-red-700 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  )
}
