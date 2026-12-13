import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Eye } from 'lucide-react'
import { isAdmin } from '@/lib/admin-auth'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { communicationProblemCount } from '@/lib/communication-health'
import { pendingWelcomeCount } from '@/lib/welcome'
import AdminNav, { type NavItem } from './AdminNav'
import LogoutButton from './LogoutButton'
import Logo from '@/components/brand/Logo'

export const dynamic = 'force-dynamic'

/**
 * Looking through a user's eyes, rather than managing them. Kept apart from the
 * working tabs because they answer a different question — not "what do I need
 * to do" but "what does this look like from the other side".
 */
const VIEWS: NavItem[] = [
  { href: '/admin/view/carpenter', label: 'האתר כפי שנגר רואה' },
  { href: '/admin/view/supplier', label: 'האתר כפי שספק רואה' },
]

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // The guard runs here, on the server, before any child renders. Nothing
  // below this point reaches the browser unless the cookie already verified.
  if (!(await isAdmin())) redirect('/admin/login')

  // Counted on every admin page rather than only on the screens they belong to:
  // work waiting on the operator should follow them around the console.
  const supabase = getSupabaseAdmin()
  const [{ count: pendingOrders }, { count: pendingSuppliers }, { count: openReports }] = await Promise.all([
    supabase.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    supabase.from('suppliers').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    supabase.from('metzion_reports').select('id', { count: 'exact', head: true }).is('resolved_at', null),
  ])
  // Bookings waiting for approval; zero on a database without promo_weeks.
  const { count: pendingPromos } = await supabase
    .from('promo_weeks')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'requested')
  // Reports on the work board; zero on a database without its tables yet.
  const { count: workReports } = await supabase
    .from('work_job_reports')
    .select('id', { count: 'exact', head: true })
    .is('resolved_at', null)

  // Mail that did not arrive this week; zero on a database without the outbox.
  const mailProblems = await communicationProblemCount()
  // People not yet welcomed; zero on a database without the welcome tables.
  const welcomeWaiting = await pendingWelcomeCount()

  const nav: NavItem[] = [
    // Orders first: it is the screen with work waiting on it every day.
    { href: '/admin/orders', label: 'הזמנות', count: pendingOrders ?? 0 },
    { href: '/admin', label: 'תוצאות' },
    { href: '/admin/communication', label: 'בריאות תקשורת', count: mailProblems },
    { href: '/admin/welcome', label: 'ברוכים הבאים', count: welcomeWaiting },
    { href: '/admin/reports', label: 'דוחות' },
    { href: '/admin/exposure', label: 'חשיפה וחיפושים' },
    { href: '/admin/products', label: 'מוצרים' },
    { href: '/admin/categories', label: 'קטגוריות' },
    { href: '/admin/campaigns', label: 'קמפיינים' },
    { href: '/admin/promotions', label: 'מוצר השבוע', count: pendingPromos ?? 0 },
    { href: '/admin/billing', label: 'חיובים' },
    { href: '/admin/suppliers', label: 'ספקים', count: pendingSuppliers ?? 0 },
    { href: '/admin/carpenters', label: 'נגריות' },
    { href: '/admin/metzion', label: 'מציאון', count: openReports ?? 0 },
    { href: '/admin/work', label: 'עבודות', count: workReports ?? 0 },
    { href: '/admin/expo', label: 'התערוכה' },
    { href: '/admin/expo-survey', label: 'בדיקת ביקוש' },
  ]

  return (
    <div dir="rtl" className="min-h-screen bg-stone-100">
      <header className="border-b border-stone-300 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3">
          <Link href="/admin/orders" className="flex items-center gap-2" aria-label="שוק הנגרים · ניהול">
            <Logo size="sm" tagline={false} />
            <span className="rounded-full bg-stone-900 px-2 py-0.5 text-xs font-semibold text-white">
              ניהול
            </span>
          </Link>
          <AdminNav items={nav} />
          <div className="ms-auto">
            <LogoutButton />
          </div>
        </div>

        <div className="border-t border-stone-200 bg-stone-50">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-1 px-5 py-1.5">
            <span className="flex items-center gap-1.5 text-sm font-medium text-stone-500">
              <Eye size={13} />
              תצוגות
            </span>
            <AdminNav items={VIEWS} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-6">{children}</main>
    </div>
  )
}
