'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Ban,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  ImagePlus,
  Link2,
  Mail,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Store,
  Trash2,
  Truck,
  X,
} from 'lucide-react'
import { telUrl } from '@/lib/phone'
import AdminMailButton from '../AdminMailButton'
import { formatIls } from '@/lib/vat'
import SupplierForm, { EMPTY_SUPPLIER, type SupplierFields } from './SupplierForm'

export interface SupplierRow {
  id: string
  company_name: string
  business_id: string
  contact_name: string | null
  phone: string | null
  email: string | null
  city: string | null
  address: string | null
  pickup_address: string | null
  min_order_value_excl_vat: number | null
  default_lead_time_days: number | null
  sells_note: string | null
  logo_url: string | null
  token: string | null
  status: string
  source: string
  created_at: string | null
  decided_at: string | null
  payment_terms: string[] | null
  terms_accepted_at: string | null
  offer_count: number
  order_count: number
  /** Message threads with carpentries and how many wait for the supplier. Never their content. */
  threads: { total: number; unanswered: number }
  /** Chose "רק הצעת מחיר" (T-023). */
  quote_only: boolean
  /** Signed up at /expo/exhibit: exhibits only, hidden from the site. */
  expo_only: boolean
  /** Quote requests it got and how many wait for an answer. Never the quoted price. */
  quotes: { total: number; open: number }
}

/** The row as the form wants it: every field a string, nulls as empty. */
function toFields(row: SupplierRow): SupplierFields {
  return {
    company_name: row.company_name,
    business_id: row.business_id,
    contact_name: row.contact_name ?? '',
    phone: row.phone ?? '',
    email: row.email ?? '',
    city: row.city ?? '',
    address: row.address ?? '',
    pickup_address: row.pickup_address ?? '',
    min_order_value_excl_vat:
      row.min_order_value_excl_vat == null ? '' : String(row.min_order_value_excl_vat),
    default_lead_time_days:
      row.default_lead_time_days == null ? '' : String(row.default_lead_time_days),
    sells_note: row.sells_note ?? '',
  }
}

/**
 * The logo, or the company's initials.
 *
 * Logos arrive in every aspect ratio there is, so the box is fixed and the
 * image is contained inside it rather than filling it — a wide logo cropped to
 * a square reads as a broken image.
 */
function SupplierLogo({ row }: { row: SupplierRow }) {
  const [failed, setFailed] = useState(false)
  const initials = row.company_name.replace(/[^\p{L}\p{N}]/gu, ' ').trim().slice(0, 2)

  if (!row.logo_url || failed) {
    return (
      <div
        aria-hidden
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-base font-bold text-stone-500"
      >
        {initials}
      </div>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={row.logo_url}
      alt=""
      onError={() => setFailed(true)}
      className="h-11 w-11 shrink-0 rounded-lg border border-stone-200 bg-white object-contain p-1"
    />
  )
}

const SOURCE_LABEL: Record<string, string> = {
  seed: 'הוקם ידנית',
  admin: 'נפתח על ידך',
  self: 'נרשם לבד',
}

const LABEL: Record<string, string> = {
  pending: 'ממתין לאישור',
  approved: 'מאושר',
  rejected: 'נדחה',
  blocked: 'חסום',
}

const TONE: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-900',
  approved: 'bg-emerald-100 text-emerald-900',
  rejected: 'bg-stone-200 text-stone-600',
  blocked: 'bg-red-100 text-red-800',
}

function formatDate(value: string | null): string {
  if (!value) return '—'
  return new Date(value).toLocaleDateString('he-IL', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  })
}

/**
 * The approved supplier's way in, shown so it can be sent by hand — for a
 * supplier the operator runs. Opening the console goes through the admin route,
 * so the link itself is never what the button follows.
 */
function EntryLink({ id, token }: { id: string; token: string }) {
  const [copied, setCopied] = useState(false)
  const link =
    typeof window === 'undefined' ? `/supplier/enter/${token}` : `${window.location.origin}/supplier/enter/${token}`

  return (
    <div className="mt-3 rounded-lg bg-white p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex min-w-0 flex-1 items-center gap-2 text-sm text-stone-700">
          <Link2 size={14} className="shrink-0 text-stone-400" />
          <span dir="ltr" className="min-w-0 break-all font-mono">/supplier/enter/{token}</span>
        </p>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link)
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            } catch {
              // Clipboard blocked; the link is on screen to select by hand.
            }
          }}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-700"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? 'הועתק' : 'העתק'}
        </button>
        <a
          href={`/api/admin/view-supplier/${id}`}
          target="_blank"
          rel="noreferrer"
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-700"
        >
          <ExternalLink size={13} />
          פתח כספק
        </a>
      </div>
      <p className="mt-1.5 text-sm text-stone-500">
        זו הכניסה שלהם, ואין סיסמה מאחוריה — מי שמחזיק בקישור יכול לשנות את המחירים שלהם.
      </p>
    </div>
  )
}

/**
 * A supplier who signed up himself keeps his link private. The operator can
 * look at the console (view-only, logged) and mail the link to the address on
 * file — the same request the supplier's own "send me my link" form makes.
 */
function SelfRunAccess({ id, email }: { id: string; email: string | null }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')

  return (
    <div className="mt-3 rounded-lg bg-white p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-sm text-stone-700">
          הספק מנהל את החשבון בעצמו. קישור הכניסה שלו לא מוצג כאן.
        </p>
        {email && (
          <button
            type="button"
            disabled={state === 'sending'}
            onClick={async () => {
              setState('sending')
              try {
                const res = await fetch('/api/supplier/login-link', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ email }),
                })
                setState(res.ok ? 'sent' : 'failed')
              } catch {
                setState('failed')
              }
            }}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-700 disabled:opacity-50"
          >
            <Mail size={13} />
            {state === 'sent' ? 'נשלח למייל שלו' : state === 'failed' ? 'השליחה נכשלה, נסה שוב' : 'שלח לו קישור כניסה למייל'}
          </button>
        )}
        <a
          href={`/api/admin/view-supplier/${id}`}
          target="_blank"
          rel="noreferrer"
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-700"
        >
          <ExternalLink size={13} />
          צפה כספק
        </a>
      </div>
      <p className="mt-1.5 text-sm text-stone-500">הצפייה נרשמת ביומן הפעולות.</p>
    </div>
  )
}

interface CardActions {
  onDecide: (row: SupplierRow, status: string) => void
  onEdit: (id: string) => void
  onLogo: (id: string, file: File) => void
  onRemoveLogo: (id: string) => void
  onDelete: (row: SupplierRow) => void
  /** An exhibition-only supplier becomes a full one: back in the catalogue, full console. */
  onToSite: (row: SupplierRow) => void
}

/**
 * One supplier: a line with the essentials, opened to everything else.
 *
 * Closed, it answers "who, and is anything wrong" — status, how many products,
 * how many orders. Open, it holds contact details, terms, the entry link and
 * every action. Applications waiting on a decision start open, because that is
 * the work on this screen.
 */
function SupplierCard({
  row,
  busy,
  actions,
}: {
  row: SupplierRow
  busy: boolean
  actions: CardActions
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const pending = row.status === 'pending'
  const [open, setOpen] = useState(pending)

  return (
    <div
      className={`overflow-hidden rounded-xl border bg-white ${
        pending ? 'border-amber-300' : row.status === 'blocked' ? 'border-red-200' : 'border-stone-200'
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 p-3 text-start hover:bg-stone-50"
      >
        <SupplierLogo row={row} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-bold text-stone-900">{row.company_name}</span>
            {row.expo_only && (
              <span className="shrink-0 rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-900">רק תערוכה</span>
            )}
          </span>
          <span className="tnum block truncate text-sm text-stone-500">
            {row.city ?? 'ללא עיר'} · {row.offer_count} מוצרים · {row.order_count} הזמנות
            {row.threads.total > 0 && ` · ${row.threads.total} שיחות`}
            {row.threads.unanswered > 0 && ` (${row.threads.unanswered} בלי מענה)`}
            {row.quote_only && ' · רק הצעת מחיר'}
            {row.quotes.total > 0 && ` · ${row.quotes.total} בקשות הצעה`}
            {row.quotes.open > 0 && ` (${row.quotes.open} בלי מענה)`}
          </span>
        </span>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-sm font-semibold ${TONE[row.status] ?? ''}`}>
          {LABEL[row.status] ?? row.status}
        </span>
        <ChevronDown size={17} className={`shrink-0 text-stone-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="border-t border-stone-100 bg-stone-50 p-4">
          <p className="tnum text-base text-stone-600">
            ח.פ {row.business_id}
            {SOURCE_LABEL[row.source] && ` · ${SOURCE_LABEL[row.source]}`}
            {' · '}נרשם {formatDate(row.created_at)}
            {row.decided_at && ` · הוחלט ${formatDate(row.decided_at)}`}
          </p>

          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-base text-stone-700">
            {row.contact_name && <span>{row.contact_name}</span>}
            {row.phone && (
              <a href={telUrl(row.phone) ?? undefined} className="flex items-center gap-1.5 hover:underline">
                <Phone size={14} className="text-stone-400" />
                <span className="tnum">{row.phone}</span>
              </a>
            )}
            {row.email && (
              <a href={`mailto:${row.email}`} className="flex items-center gap-1.5 hover:underline">
                <Mail size={14} className="text-stone-400" />
                {row.email}
              </a>
            )}
          </div>

          <div className="mt-3">
            <AdminMailButton side="supplier" id={row.id} email={row.email} name={row.company_name} />
          </div>

          {row.sells_note && (
            <p className="mt-3 rounded-lg bg-white p-3 text-base text-stone-700">{row.sells_note}</p>
          )}

          {/* The terms a carpenter is held to. Blank ones are said out loud rather
              than left off, because an unset minimum is a surprise at checkout. */}
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-stone-500">
            <span className="flex items-center gap-1.5">
              <Truck size={13} />
              מינימום{' '}
              <span className="tnum font-semibold text-stone-700">
                {row.min_order_value_excl_vat ? formatIls(row.min_order_value_excl_vat) : 'לא הוגדר'}
              </span>
            </span>
            <span>
              אספקה{' '}
              <span className="font-semibold text-stone-700">
                {row.default_lead_time_days != null ? `${row.default_lead_time_days} ימים` : 'לא הוגדר'}
              </span>
            </span>
            <span>
              תשלום{' '}
              <span className="font-semibold text-stone-700">
                {row.payment_terms?.length ? row.payment_terms.join(' / ') : 'לא הוגדר'}
              </span>
            </span>
            {row.pickup_address && <span>איסוף מ{row.pickup_address}</span>}
            <span>
              תקנון{' '}
              <span className="font-semibold text-stone-700">
                {row.terms_accepted_at ? `אושר ${formatDate(row.terms_accepted_at)}` : 'עוד לא אישר'}
              </span>
            </span>
          </div>

          {row.status === 'approved' &&
            (row.source === 'self' ? (
              <SelfRunAccess id={row.id} email={row.email} />
            ) : (
              row.token && <EntryLink id={row.id} token={row.token} />
            ))}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {pending && (
              <>
                <button
                  type="button"
                  onClick={() => actions.onDecide(row, 'approved')}
                  disabled={busy}
                  className="flex h-10 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-base font-semibold text-white disabled:opacity-50"
                >
                  <Check size={16} />
                  אשר ספק
                </button>
                <button
                  type="button"
                  onClick={() => actions.onDecide(row, 'rejected')}
                  disabled={busy}
                  className="flex h-10 items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 text-base font-semibold text-stone-700 disabled:opacity-50"
                >
                  <X size={16} />
                  דחה
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => actions.onEdit(row.id)}
              disabled={busy}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-base font-semibold text-stone-700 disabled:opacity-50"
            >
              <Pencil size={15} />
              ערוך
            </button>

            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,image/svg+xml"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) actions.onLogo(row.id, file)
                event.target.value = ''
              }}
            />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={busy}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-base font-semibold text-stone-700 disabled:opacity-50"
            >
              <ImagePlus size={15} />
              {row.logo_url ? 'החלף לוגו' : 'לוגו'}
            </button>
            {row.logo_url && (
              <button
                type="button"
                onClick={() => actions.onRemoveLogo(row.id)}
                disabled={busy}
                className="flex h-10 items-center gap-1.5 rounded-lg px-2 text-base text-stone-500 hover:bg-stone-100 disabled:opacity-50"
              >
                <Trash2 size={14} />
                הסר לוגו
              </button>
            )}

            {row.status === 'approved' && (
              <button
                type="button"
                onClick={() => actions.onDecide(row, 'blocked')}
                disabled={busy}
                className="flex h-10 items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 text-base font-semibold text-red-800 disabled:opacity-50"
              >
                <Ban size={15} />
                חסום
              </button>
            )}
            {row.expo_only && row.status === 'approved' && (
              <button
                type="button"
                onClick={() => actions.onToSite(row)}
                disabled={busy}
                className="flex h-10 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-base font-semibold text-stone-700 disabled:opacity-50"
              >
                <Store size={15} />
                הפוך לספק באתר
              </button>
            )}
            {row.status === 'blocked' && (
              <button
                type="button"
                onClick={() => actions.onDecide(row, 'approved')}
                disabled={busy}
                className="flex h-10 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-base font-semibold text-white disabled:opacity-50"
              >
                <RotateCcw size={15} />
                בטל חסימה
              </button>
            )}
            {row.status === 'rejected' && (
              <button
                type="button"
                onClick={() => actions.onDecide(row, 'pending')}
                disabled={busy}
                className="flex h-10 items-center gap-1.5 rounded-lg px-3 text-base text-stone-600 hover:bg-stone-100 disabled:opacity-50"
              >
                <RotateCcw size={14} />
                החזר לבדיקה
              </button>
            )}

            <button
              type="button"
              onClick={() => actions.onDelete(row)}
              disabled={busy}
              className="ms-auto flex h-10 items-center gap-1.5 rounded-lg px-3 text-base font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              <Trash2 size={15} />
              מחק מהאתר
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

interface Impact {
  orderLines: number
  offers: number
  soleProducts: string[]
  sharedProducts: number
}

/**
 * The last stop before a supplier is deleted, with the consequences spelled out
 * from the database rather than guessed: how many prices go, which products
 * leave the catalogue because only this supplier sold them, and how many stay
 * because another supplier sells them too. Deleting needs a tick that says the
 * operator read it.
 */
function DeleteDialog({
  row,
  onCancel,
  onConfirm,
}: {
  row: SupplierRow
  onCancel: () => void
  onConfirm: () => Promise<void>
}) {
  const [impact, setImpact] = useState<Impact | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [understood, setUnderstood] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch(`/api/admin/suppliers?impact=${row.id}`)
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'לא הצלחנו לבדוק מה יימחק')
        if (!cancelled) setImpact(data as Impact)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'לא הצלחנו לבדוק מה יימחק')
      })
    return () => {
      cancelled = true
    }
  }, [row.id])

  const blocked = (impact?.orderLines ?? 0) > 0

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-supplier-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/50 sm:items-center sm:p-4"
    >
      <div className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 sm:max-w-lg sm:rounded-2xl">
        <h2 id="delete-supplier-title" className="text-lg font-bold text-stone-900">
          מחיקת {row.company_name}
        </h2>

        {!impact && !error && <p className="mt-4 text-base text-stone-600">בודק מה יימחק…</p>}
        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-base text-red-700">{error}</p>}

        {impact && blocked && (
          <p className="mt-4 rounded-lg bg-amber-50 p-3 text-base text-amber-900">
            לספק הזה יש הזמנות, ולכן אי אפשר למחוק אותו — ההזמנות הן הרישום של מי מכר מה. אפשר לחסום
            אותו: הוא לא ייכנס והמוצרים שלו ייעלמו מהקטלוג, ושום דבר לא יימחק.
          </p>
        )}

        {impact && !blocked && (
          <div className="mt-4 space-y-3 text-base">
            <div className="rounded-lg bg-red-50 p-3 text-red-900">
              <p className="font-bold">יימחק לצמיתות:</p>
              <ul className="mt-1 list-disc space-y-0.5 ps-5">
                <li>הספק, הפרטים והלוגו שלו, וקישור הכניסה</li>
                <li className="tnum">{impact.offers} מחירים שהוא הזין</li>
                <li className="tnum">
                  {impact.soleProducts.length} מוצרים שרק הוא מוכר — ייצאו מהקטלוג
                </li>
              </ul>
              {impact.soleProducts.length > 0 && (
                <p className="mt-2 max-h-28 overflow-y-auto rounded bg-white/60 p-2 text-sm leading-relaxed text-red-800">
                  {impact.soleProducts.join(' · ')}
                </p>
              )}
            </div>
            <div className="rounded-lg bg-emerald-50 p-3 text-emerald-900">
              <p className="font-bold">יישאר:</p>
              <p className="tnum mt-1">
                {impact.sharedProducts > 0
                  ? `${impact.sharedProducts} מוצרים שגם ספקים אחרים מוכרים — נשארים בקטלוג עם המחירים שלהם`
                  : 'אין מוצרים שספק אחר מוכר'}
              </p>
            </div>
            <label className="flex items-start gap-3 rounded-lg border border-stone-200 p-3">
              <input
                type="checkbox"
                checked={understood}
                onChange={(e) => setUnderstood(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-red-700"
              />
              <span className="text-stone-800">הבנתי שהמחיקה סופית ואי אפשר לשחזר אותה</span>
            </label>
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="h-12 flex-1 rounded-lg border border-stone-300 font-semibold text-stone-700"
          >
            ביטול
          </button>
          {impact && !blocked && (
            <button
              type="button"
              onClick={async () => {
                setBusy(true)
                await onConfirm()
                setBusy(false)
              }}
              disabled={!understood || busy}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-red-700 font-bold text-white disabled:opacity-40"
            >
              <Trash2 size={17} />
              {busy ? 'מוחק…' : 'מחק לצמיתות'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default function SuppliersClient({ rows }: { rows: SupplierRow[] }) {
  const router = useRouter()
  const [deleting, setDeleting] = useState<SupplierRow | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  // 'new' while opening a supplier, a supplier id while editing one.
  const [editing, setEditing] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  // Anything waiting on a decision floats to the top: it is the only part of
  // this screen with work on it.
  // "רק תערוכה": the companies that signed up at /expo/exhibit, or everyone else.
  const [kind, setKind] = useState<'all' | 'expo' | 'site'>('all')
  const expoCount = rows.filter((row) => row.expo_only).length
  const { pending, decided } = useMemo(() => {
    const shown = rows.filter((row) => (kind === 'all' ? true : kind === 'expo' ? row.expo_only : !row.expo_only))
    return {
      pending: shown.filter((row) => row.status === 'pending'),
      decided: shown.filter((row) => row.status !== 'pending'),
    }
  }, [rows, kind])

  const request = async (id: string, url: string, init: RequestInit, fallback: string) => {
    setBusy(id)
    setMessage(null)
    try {
      const response = await fetch(url, init)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || fallback)
      router.refresh()
      return true
    } catch (err) {
      setMessage(err instanceof Error ? err.message : fallback)
      return false
    } finally {
      setBusy(null)
    }
  }

  const save = async (fields: SupplierFields) => {
    const creating = editing === 'new'
    setBusy(editing)
    setFormError(null)
    try {
      const response = await fetch('/api/admin/suppliers', {
        method: creating ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(creating ? fields : { id: editing, ...fields }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'השמירה נכשלה')
      setEditing(null)
      router.refresh()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'השמירה נכשלה')
    } finally {
      setBusy(null)
    }
  }

  const actions: CardActions = {
    onEdit: (id) => {
      setEditing(id)
      setFormError(null)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    onLogo: (id, file) => {
      const data = new FormData()
      data.append('id', id)
      data.append('file', file)
      void request(id, '/api/admin/suppliers', { method: 'PATCH', body: data }, 'ההעלאה נכשלה')
    },
    onRemoveLogo: (id) =>
      void request(
        id,
        '/api/admin/suppliers',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, logo_url: null }),
        },
        'ההסרה נכשלה'
      ),
    onDecide: (row, status) => {
      if (
        status === 'blocked' &&
        !confirm(
          `לחסום את ${row.company_name}?\nהמוצרים שלו ייעלמו מהקטלוג והוא לא יוכל להיכנס. שום דבר לא נמחק, ואפשר לבטל בכל רגע.`
        )
      ) {
        return
      }
      void request(
        row.id,
        '/api/admin/suppliers',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: row.id, status }),
        },
        'הפעולה נכשלה'
      )
    },
    onDelete: (row) => setDeleting(row),
    onToSite: (row) => {
      if (!confirm(`להפוך את ${row.company_name} לספק מלא באתר?\nהוא יקבל את כל ממשק הספק, והמוצרים שיעלה יופיעו בקטלוג. הביתן בתערוכה נשאר.`)) return
      void request(
        row.id,
        '/api/admin/suppliers',
        { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: row.id, expo_only: false }) },
        'הפעולה נכשלה'
      )
    },
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-900">ספקים</h1>
          <p className="mt-1 text-base text-stone-600">
            ספק נרשם דרך <span className="font-mono text-sm">/supplier/join</span> ומחכה לאישור שלך — או
            שאתה פותח אותו בעצמך, וזה כבר מאושר. לחיצה על ספק פותחת את כל הפרטים.
          </p>
        </div>
        {editing === null && (
          <button
            type="button"
            onClick={() => {
              setEditing('new')
              setFormError(null)
            }}
            className="flex h-10 shrink-0 items-center gap-2 rounded-lg bg-stone-900 px-4 text-base font-semibold text-white"
          >
            <Plus size={16} />
            ספק חדש
          </button>
        )}
      </div>

      {editing !== null && (
        <SupplierForm
          // Remounts when the target changes, so the fields never carry over
          // from the supplier you were editing a moment ago.
          key={editing}
          mode={editing === 'new' ? 'create' : 'edit'}
          initial={
            editing === 'new' ? EMPTY_SUPPLIER : toFields(rows.find((row) => row.id === editing)!)
          }
          busy={busy === editing}
          error={formError}
          onSubmit={save}
          onCancel={() => {
            setEditing(null)
            setFormError(null)
          }}
        />
      )}

      {expoCount > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="סינון לפי סוג">
          {(
            [
              ['all', `הכל (${rows.length})`],
              ['site', `ספקים באתר (${rows.length - expoCount})`],
              ['expo', `רק תערוכה (${expoCount})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={kind === key}
              onClick={() => setKind(key)}
              className={`h-10 rounded-full border px-3 text-base font-semibold ${
                kind === key ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 bg-white text-stone-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {message && <p className="rounded-lg bg-red-50 p-3 text-base text-red-700">{message}</p>}

      {deleting && (
        <DeleteDialog
          row={deleting}
          onCancel={() => setDeleting(null)}
          onConfirm={async () => {
            const ok = await request(
              deleting.id,
              `/api/admin/suppliers?id=${deleting.id}`,
              { method: 'DELETE' },
              'המחיקה נכשלה'
            )
            if (ok) setDeleting(null)
          }}
        />
      )}

      {pending.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-base font-bold text-stone-900">ממתינים לאישור ({pending.length})</h2>
          {pending.map((row) => (
            <SupplierCard key={row.id} row={row} busy={busy === row.id} actions={actions} />
          ))}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-base font-bold text-stone-900">
          {pending.length > 0 ? `כל השאר (${decided.length})` : `ספקים (${decided.length})`}
        </h2>
        {decided.length === 0 ? (
          <p className="rounded-xl border border-stone-200 bg-white p-8 text-center text-stone-600">
            אין עדיין ספקים.
          </p>
        ) : (
          decided.map((row) => (
            <SupplierCard key={row.id} row={row} busy={busy === row.id} actions={actions} />
          ))
        )}
      </section>
    </div>
  )
}
