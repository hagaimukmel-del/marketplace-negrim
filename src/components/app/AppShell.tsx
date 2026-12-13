'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bell, Briefcase, ClipboardList, DoorOpen, FileText, Handshake, Home, LayoutGrid, MessageSquare, Recycle, Search, ShoppingBag, Store, UserRound } from 'lucide-react'
import { useCart } from '@/lib/cart-context'
import HomeScreenLaunch from './HomeScreenLaunch'
import { LogoMark } from '@/components/brand/Logo'
import { ChatContainer } from '@/components/chat/ChatContainer'
import { AgentAvatar } from '@/components/chat/AgentAvatar'
import { OpenAgentContext } from '@/components/chat/agent-context'
import { useChat } from '@/hooks/useChat'
import { getCarpenterToken } from '@/lib/carpenter-session'
import { useEffect, useRef, useState } from 'react'

function Wordmark({ onDark = false }: { onDark?: boolean }) {
  return (
    <span dir="ltr" className="flex flex-col leading-none" aria-hidden>
      <span className={`text-[15px] font-extrabold tracking-[0.02em] ${onDark ? 'text-white' : 'text-navy'}`} style={{ fontFamily: 'ui-sans-serif, "Segoe UI", Arial, sans-serif' }}>
        NAGARIM
      </span>
      <span className="mt-[3px] text-[7.5px] font-bold tracking-[0.3em] text-[#DC6F0C]" style={{ fontFamily: 'ui-sans-serif, "Segoe UI", Arial, sans-serif' }}>
        B2B MARKETPLACE
      </span>
    </span>
  )
}

/** The bell: everything new from suppliers — quotes, order answers, messages. */
function BellLink({ unread }: { unread: number }) {
  return (
    <Link
      href="/app/notifications"
      aria-label={unread ? `התראות, ${unread} חדשות` : 'התראות'}
      className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-hair bg-white text-navy"
    >
      <Bell size={20} />
      {unread > 0 && (
        <span className="tnum absolute -end-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#DC6F0C] px-1 text-[11px] font-bold text-white">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </Link>
  )
}

/**
 * The frame every screen of the purchasing app sits in.
 *
 * On a phone: the logo and search on top, five destinations at the bottom, the
 * order in the middle as the one amber button carrying the number of lines in
 * it. On a desktop the same destinations become a navy sidebar, and search and
 * the order button move to the head of the page.
 */
export default function AppShell({
  attention,
  unread,
  notifications = 0,
  quotes,
  initial,
  signedIn,
  workOpen = false,
  jobsOpen = false,
  expoOpen = false,
  children,
}: {
  /** No carpentry signed in: the avatar becomes the way in. */
  signedIn: boolean
  /** Orders that want the carpenter — the dot on "הזמנות". */
  attention: number
  /** Message threads with an answer the carpenter has not opened — the dot on "הודעות". */
  unread: number
  /** Unread notifications — the bell. */
  notifications?: number
  /** Answered quotes waiting for the carpenter (T-023). */
  quotes: number
  /** First letter of the carpentry, for the avatar. */
  initial: string
  /** The work board is open (WORK_BOARD_OPEN): drops "בקרוב" from its link. */
  workOpen?: boolean
  /** דרושים is open (JOBS_BOARD_OPEN): drops "בהמשך" from its link. */
  jobsOpen?: boolean
  /** The operator opened the exhibition's door (/admin/expo): shows it at the top of the menu. */
  expoOpen?: boolean
  children: React.ReactNode
}) {
  const pathname = usePathname() ?? '/app'
  const { isOpen, setIsOpen, messages } = useChat('demo')
  const [carpenterId, setCarpenterId] = useState('demo')
  const cart = useCart()
  const lines = cart.items.length

  // Load carpenter token from localStorage if available
  useEffect(() => {
    const token = getCarpenterToken()
    if (token) {
      setCarpenterId(token)
    }
  }, [])

  const is = (href: string) => (href === '/app' ? pathname === '/app' : pathname.startsWith(href))
  const catalogActive = is('/app/catalog') || is('/app/product')
  // Exact match: a prefix test would also light up on /app/orders
  const cartActive = pathname === '/app/order'

  // A query handed over from the search bar is asked as soon as the chat opens
  const askAgent = useRef<((query: string) => void) | null>(null)
  const openAgent = (query?: string) => {
    setIsOpen(true)
    if (query?.trim()) askAgent.current?.(query)
  }

  return (
    <OpenAgentContext.Provider value={openAgent}>
    <HomeScreenLaunch />
    <div className="min-h-dvh bg-warm text-ink md:grid md:grid-cols-[236px_minmax(0,1fr)]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-5 bg-navy px-3.5 py-5 text-slate-200 md:flex">
        <Link href="/app" className="flex items-center gap-2.5 px-1" aria-label="נגרים B2B — בית">
          <LogoMark size={36} tile />
          <Wordmark onDark />
        </Link>
        <nav className="grid gap-0.5" aria-label="ניווט ראשי">
          <SideLink href="/app" label="בית" active={is('/app')} icon={<Home size={19} />} />
          {/* The exhibition's door: only while the operator keeps it open, so it never sits there between editions */}
          {expoOpen && (
            <Link
              href="/app/expo"
              aria-current={is('/app/expo') ? 'page' : undefined}
              className={`my-1 flex items-center gap-2.5 rounded-[10px] bg-gradient-to-b from-[#FFB13B] to-[#F29A12] px-2.5 py-2 text-[15px] font-bold text-navy hover:brightness-105 ${is('/app/expo') ? 'ring-2 ring-white/70' : ''}`}
            >
              <DoorOpen size={19} className="shrink-0" />
              <span className="whitespace-nowrap">התערוכה</span>
              <span className="ms-auto rounded-full bg-navy/15 px-1.5 text-[11px] font-bold">פתוחה</span>
            </Link>
          )}
          {/* The work network stands out from the purchasing items: it is a different kind of place */}
          <Link
            href="/app/work"
            aria-current={is('/app/work') ? 'page' : undefined}
            className={`my-1 flex items-center gap-2.5 rounded-[10px] bg-[#0E5E5E] px-2.5 py-2 text-[15px] font-bold text-white hover:bg-[#0B4F4F] ${is('/app/work') ? 'ring-2 ring-[#7FC8C2]' : ''}`}
          >
            <Handshake size={19} className="shrink-0" />
            <span className="whitespace-nowrap">נגרים עובדים ביחד</span>
            {!workOpen && <span className="ms-auto rounded-full bg-white/20 px-1.5 text-[11px] font-bold">בקרוב</span>}
          </Link>
          <SideLink href="/app/catalog" label="קטלוג" active={catalogActive} icon={<LayoutGrid size={19} />} />
          <SideLink href="/app/suppliers" label="ספקים" active={is('/app/suppliers')} icon={<Store size={19} />} />
          <SideLink href="/app/order" label="עגלה" active={cartActive} icon={<ShoppingBag size={19} />} count={lines} />
          <button
            type="button"
            onClick={() => openAgent()}
            aria-pressed={isOpen}
            className={`flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-start text-[15px] ${isOpen ? 'bg-white/10 font-bold text-white' : 'font-medium text-slate-300 hover:bg-white/5'}`}
          >
            <AgentAvatar size={22} />
            עוזר הרכש
          </button>
          <SideLink href="/app/orders" label="הזמנות" active={is('/app/orders')} icon={<ClipboardList size={19} />} count={attention} />
          {signedIn && (
            <SideLink href="/app/quotes" label="הצעות מחיר" active={is('/app/quotes')} icon={<FileText size={19} />} count={quotes} />
          )}
          {signedIn && (
            <SideLink href="/app/messages" label="הודעות" active={is('/app/messages')} icon={<MessageSquare size={19} />} count={unread} />
          )}
          <SideLink href="/app/metzion" label="מציאון" active={is('/app/metzion')} icon={<Recycle size={19} />} />
          <SideLink href={signedIn ? '/app/account' : '/join'} label={signedIn ? 'הנגרייה שלי' : 'כניסה / הרשמה'} active={is('/app/account')} icon={<UserRound size={19} />} />
          {/* Out of the sidebar while it is closed; the home screen still explains it */}
          {(jobsOpen || is('/app/jobs')) && (
            <SideLink href="/app/jobs" label="דרושים" active={is('/app/jobs')} icon={<Briefcase size={19} />} tag={jobsOpen ? undefined : 'בהמשך'} />
          )}
        </nav>
      </aside>

      <div className="min-w-0">
        {/* Phone top bar */}
        <header className="sticky top-0 z-30 flex h-[60px] items-center gap-2.5 bg-warm/95 px-4 backdrop-blur md:hidden">
          <Link href="/app" className="flex items-center gap-2.5" aria-label="נגרים B2B — בית">
            <LogoMark size={32} tile />
            <Wordmark />
          </Link>
          <span className="flex-1" />
          {signedIn && <BellLink unread={notifications} />}
          <Link
            href="/app/work"
            aria-label="נגרים עובדים ביחד"
            aria-current={is('/app/work') ? 'page' : undefined}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0E5E5E] px-2.5 text-sm font-bold text-white"
          >
            <Handshake size={19} />
            <span className="hidden min-[400px]:inline">עובדים ביחד</span>
          </Link>
          <Link href="/app/catalog?focus=search" aria-label="חיפוש" className="grid h-10 w-10 place-items-center rounded-xl border border-hair bg-white text-navy">
            <Search size={20} />
          </Link>
          {signedIn ? (
            <Link href="/app/account" aria-label="הנגרייה שלי" className="grid h-9 w-9 place-items-center rounded-full bg-navy text-[15px] font-bold text-white">
              {initial}
            </Link>
          ) : (
            <Link href="/join" className="inline-flex h-10 items-center rounded-xl bg-navy px-3 text-sm font-bold text-white">
              כניסה
            </Link>
          )}
        </header>
        {expoOpen && !is('/app/expo') && (
          <Link
            href="/app/expo"
            className="flex items-center gap-2 bg-gradient-to-b from-[#FFB13B] to-[#F29A12] px-4 py-2 text-sm font-bold text-navy md:hidden"
          >
            <DoorOpen size={18} className="shrink-0" />
            התערוכה פתוחה עכשיו
            <span className="ms-auto">כניסה ←</span>
          </Link>
        )}

        {/* Desktop head */}
        <header className="sticky top-0 z-30 hidden items-center gap-3.5 border-b border-hair bg-warm px-7 py-3.5 md:flex">
          <form action="/app/catalog" className="relative w-full max-w-[520px]">
            <Search size={19} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              name="q"
              type="search"
              placeholder="מה אתה צריך? מוצר, מותג, מק״ט או ספק"
              aria-label="חיפוש"
              className="h-11 w-full rounded-xl border-[1.5px] border-hair bg-white ps-11 pe-3.5 text-[15px] placeholder:text-faint"
            />
          </form>
          {/* Searching and asking sit together: what the search bar can't find, the agent may */}
          <button
            type="button"
            onClick={() => openAgent()}
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-[11px] border-[1.5px] border-hair bg-white pe-3.5 ps-1.5 text-[15px] font-bold text-navy hover:bg-warm"
          >
            <AgentAvatar size={26} />
            שאל את עוזר הרכש
          </button>
          <Link
            href="/app/work"
            aria-label="נגרים עובדים ביחד"
            aria-current={is('/app/work') ? 'page' : undefined}
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-[11px] bg-[#0E5E5E] px-3.5 text-[15px] font-bold text-white hover:bg-[#0B4F4F]"
          >
            <Handshake size={18} />
            <span className="hidden lg:inline">נגרים עובדים ביחד</span>
            <span className="lg:hidden">ביחד</span>
          </Link>
          <span className="flex-1" />
          {signedIn && <BellLink unread={notifications} />}
          <Link href="/app/order" className="inline-flex h-11 shrink-0 items-center gap-2 rounded-[11px] bg-brand px-4 font-bold text-navy hover:bg-brand-hover">
            <ShoppingBag size={18} />
            {lines ? (
              <>
                עגלה · <span className="tnum">{lines}</span>
              </>
            ) : (
              'עגלה'
            )}
          </Link>
          {signedIn ? (
            <Link href="/app/account" aria-label="הנגרייה שלי" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-navy font-bold text-white">
              {initial}
            </Link>
          ) : (
            <Link href="/join" className="inline-flex h-10 items-center rounded-xl bg-navy px-3.5 text-sm font-bold text-white">
              כניסה / הרשמה
            </Link>
          )}
        </header>

        <main className="mx-auto w-full max-w-[1120px] px-4 pb-28 pt-1 md:px-7 md:pb-12 md:pt-6">
          {children}
          {/* What every public page owes its visitors, kept quiet at the end. */}
          <footer className="mt-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-hair pt-4 text-xs text-faint">
            <span className="flex items-center gap-1.5">
              <LogoMark size={16} tile /> © נגרים B2B · שוק הנגרים
            </span>
            <Link href="/terms" className="hover:text-ink">תקנון ותנאי שימוש</Link>
            <Link href="/terms#privacy" className="hover:text-ink">מדיניות פרטיות</Link>
            <Link href="/supplier/join" className="hover:text-ink">ספקים</Link>
          </footer>
        </main>
      </div>

      {/* FAB Agent Button - Phone only; kept off the cart and an exhibition stand, so nothing sits over their own buttons */}
      {!cartActive && !pathname.startsWith('/app/expo/stands/') && (
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-24 start-4 z-30 flex h-16 w-16 items-center justify-center rounded-full border-[3px] border-white bg-brand-soft shadow-[0_8px_24px_rgba(30,42,59,.35)] transition-shadow hover:shadow-[0_12px_32px_rgba(30,42,59,.45)] active:scale-95 md:hidden"
        aria-label="שאל את עוזר הרכש"
      >
        <AgentAvatar size={58} />
      </button>
      )}

      {/* The same bubble on a wide screen, with its name, on the side away from the sidebar */}
      {!cartActive && !isOpen && (
        <button
          type="button"
          onClick={() => openAgent()}
          className="fixed bottom-6 end-6 z-30 hidden h-16 items-center gap-3 rounded-full bg-navy pe-6 ps-1.5 text-[16px] font-bold text-white shadow-[0_8px_24px_rgba(30,42,59,.35)] transition-shadow hover:shadow-[0_12px_32px_rgba(30,42,59,.45)] active:scale-95 md:flex"
        >
          <AgentAvatar size={52} />
          שאל את עוזר הרכש
        </button>
      )}

      {/* Chat Modal */}
      <ChatContainer
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        carpenterId={carpenterId}
        askRef={askAgent}
      />

      {/* Phone bottom navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-hair bg-white/[.98] px-1 pb-[max(14px,env(safe-area-inset-bottom))] pt-1.5 md:hidden"
        aria-label="ניווט ראשי"
      >
        <BottomLink href="/app" label="בית" active={is('/app')} icon={<Home size={22} />} />
        <BottomLink href="/app/catalog" label="קטלוג" active={catalogActive} icon={<LayoutGrid size={22} />} />
        <Link href="/app/order" aria-current={cartActive ? 'page' : undefined} className="flex flex-col items-center gap-0.5 text-xs font-semibold text-navy">
          <span className="relative -mt-5 grid h-[46px] w-[46px] place-items-center rounded-full bg-brand text-navy shadow-[0_6px_16px_rgba(242,154,18,.35)]">
            <ShoppingBag size={23} />
            {lines > 0 && (
              <span className="tnum absolute -end-1 -top-1 min-w-[21px] rounded-full border-2 border-white bg-navy px-1 text-center text-xs font-bold leading-[17px] text-white">
                {lines}
              </span>
            )}
          </span>
          עגלה
        </Link>
        <BottomLink href="/app/orders" label="הזמנות" active={is('/app/orders') || is('/app/quotes')} icon={<ClipboardList size={22} />} dot={attention > 0 || quotes > 0} />
        {/* The account is the avatar in the top bar; this slot is the Metzion (product review, 2026-11-11) */}
        <BottomLink href="/app/metzion" label="מציאון" active={is('/app/metzion')} icon={<Recycle size={22} />} />
      </nav>
    </div>
    </OpenAgentContext.Provider>
  )
}

function SideLink({ href, label, active, icon, count, tag }: { href: string; label: string; active: boolean; icon: React.ReactNode; count?: number; tag?: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[15px] ${active ? 'bg-white/10 font-bold text-white' : 'font-medium text-slate-300 hover:bg-white/5'}`}
    >
      {icon}
      {label}
      {count ? <span className="tnum ms-auto rounded-full bg-brand px-1.5 text-xs font-bold text-navy">{count}</span> : null}
      {tag && <span className="ms-auto rounded-full bg-white/15 px-1.5 text-[11px] font-bold text-slate-200">{tag}</span>}
    </Link>
  )
}

function BottomLink({ href, label, active, icon, dot }: { href: string; label: string; active: boolean; icon: React.ReactNode; dot?: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`relative flex min-h-12 flex-col items-center gap-0.5 py-1.5 text-xs font-semibold ${active ? 'text-navy' : 'text-gray-500'}`}
    >
      {active && <span className="absolute -top-1.5 h-[3px] w-[22px] rounded-full bg-brand" />}
      {dot && <span className="absolute start-[calc(50%+6px)] top-1 h-2 w-2 rounded-full border-2 border-white bg-brand box-content" />}
      {icon}
      {label}
    </Link>
  )
}
