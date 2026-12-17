'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, Briefcase, DoorOpen, LogOut, MessageSquare, Recycle, Store } from 'lucide-react'
import { LogoMark } from '@/components/brand/Logo'

/**
 * The supplier's header: who you are, and the way out.
 *
 * Navigation between screens lives in the app's own tabs, so this stays thin.
 * The sign-out exists from the first day because the alternative is what we
 * once shipped for the carpenters — a long session and no way to end it.
 */
export default function SupplierNav({
  company,
  logo,
  unread,
  notifications,
  jobsOpen = false,
  expo = false,
}: {
  /** An exhibition edition is coming up or running: the stand editor is open. */
  expo?: boolean
  /** דרושים is open (JOBS_BOARD_OPEN); until then its link says בהמשך. */
  jobsOpen?: boolean
  company: string
  logo: string | null
  /** Threads waiting for the supplier. */
  unread: number
  /** Unread notifications: new orders, quote requests, messages. */
  notifications: number
}) {
  const router = useRouter()
  const [leaving, setLeaving] = useState(false)

  const signOut = async () => {
    if (!confirm('לצאת מהחשבון במכשיר הזה?')) return
    setLeaving(true)
    try {
      await fetch('/api/supplier/session', { method: 'DELETE' })
    } catch {
      // Offline. The cookie expires by itself.
    }
    router.replace('/supplier/join')
    router.refresh()
  }

  return (
    <nav className="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-4xl items-center gap-3 px-4">
        <Link href="/supplier" aria-label="שוק הנגרים — ממשק הספק" className="shrink-0">
          <LogoMark size={30} />
        </Link>
        <span className="h-6 w-px shrink-0 bg-stone-200" aria-hidden />
        <Link href="/supplier" className="flex min-w-0 items-center gap-2">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logo}
              alt=""
              className="h-9 w-9 shrink-0 rounded-lg border border-stone-200 bg-white object-contain p-0.5"
            />
          ) : (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-stone-500">
              <Store size={17} />
            </span>
          )}
          <span className="truncate font-bold text-stone-900">{company}</span>
        </Link>
        <span className="hidden shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-sm font-semibold text-emerald-800 sm:inline">
          ספק
        </span>

        {expo && (
          <Link
            href="/supplier/expo"
            aria-label="הביתן שלי בתערוכה"
            className="ms-auto flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-2.5 text-sm font-semibold text-orange-900 hover:bg-orange-100"
          >
            <DoorOpen size={18} />
            <span className="hidden sm:inline">תערוכה</span>
          </Link>
        )}
        <Link
          href="/supplier/metzion"
          aria-label="המציאון: המודעות שלי"
          className={`${expo ? '' : 'ms-auto '}flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50`}
        >
          <Recycle size={18} />
          <span className="hidden sm:inline">מציאון</span>
        </Link>
        <Link
          href="/supplier/jobs"
          aria-label="דרושים"
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50"
        >
          <Briefcase size={18} />
          <span className="hidden sm:inline">דרושים</span>
          {!jobsOpen && <span className="hidden rounded-full bg-amber-100 px-1.5 text-[11px] font-bold text-amber-900 sm:inline">בהמשך</span>}
        </Link>
        <Link
          href="/supplier/messages"
          aria-label={unread ? `הודעות, ${unread} מחכות לתשובה` : 'הודעות'}
          className="relative grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-50"
        >
          <MessageSquare size={19} />
          {unread > 0 && (
            <span className="tnum absolute -end-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-xs font-bold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Link>
        <Link
          href="/supplier/notifications"
          aria-label={notifications ? `התראות, ${notifications} חדשות` : 'התראות'}
          className="relative grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-50"
        >
          <Bell size={19} />
          {notifications > 0 && (
            <span className="tnum absolute -end-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-xs font-bold text-white">
              {notifications > 9 ? '9+' : notifications}
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={signOut}
          disabled={leaving}
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2 text-base text-stone-500 hover:bg-stone-100 hover:text-stone-900 disabled:opacity-50"
        >
          <LogOut size={16} />
          <span className="hidden sm:inline">{leaving ? 'יוצא…' : 'יציאה'}</span>
        </button>
      </div>
    </nav>
  )
}
