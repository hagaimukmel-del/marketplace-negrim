import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Bookmark, Building2 } from 'lucide-react'
import { isAdmin } from '@/lib/admin-auth'
import { getSessionCarpenter } from '@/lib/carpenter-auth'
import { EXPO_TITLE } from '@/lib/expo'
import { expoDoorOpen } from '@/lib/expo-server'
import { loadCurrentEdition } from '@/lib/expo-stand'
import { listStands, type StandCard } from '@/lib/expo-visit'

export const dynamic = 'force-dynamic'

export const metadata = { title: `${EXPO_TITLE} — שוק הנגרים` }

/**
 * The exhibition's entry: the halls by number, each stand under its supplier's
 * name. A plain list until the hall map is built. Only a signed-in carpentry
 * sees the stands, and only while the operator has opened the door in
 * /admin/expo; the operator follows the build here at any time.
 */
export default async function ExpoPage() {
  const [open, admin, carpenter] = await Promise.all([expoDoorOpen(), isAdmin(), getSessionCarpenter()])
  if (!open && !admin) notFound()

  if (!carpenter && !admin) {
    return (
      <div className="mx-auto grid max-w-xl justify-items-center gap-4 py-12 text-center">
        <h1 className="m-0 text-3xl font-extrabold text-navy">{EXPO_TITLE}</h1>
        <p className="m-0 text-[17px] text-muted">כדי לבקר בתערוכה צריך להירשם. ההרשמה חינם ולוקחת דקה.</p>
        <Link href={`/join?next=${encodeURIComponent('/app/expo')}`} className="inline-flex h-12 items-center rounded-xl bg-brand px-6 text-[16px] font-bold text-navy">
          הרשמה לתערוכה או כניסה
        </Link>
      </div>
    )
  }

  const edition = await loadCurrentEdition()
  const stands = edition ? await listStands(edition.id, carpenter?.id ?? null) : []
  const halls = new Map<number, StandCard[]>()
  for (const stand of stands) halls.set(stand.hallNo, [...(halls.get(stand.hallNo) ?? []), stand])

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {!open && (
        <p className="m-0 rounded-xl border border-brand-line bg-brand-soft px-4 py-2.5 text-[14.5px] font-semibold text-attn">הדלת סגורה. רק מנהל האתר רואה את הדף.</p>
      )}
      <header>
        <h1 className="m-0 text-balance text-[28px] font-extrabold text-navy md:text-[34px]">{EXPO_TITLE}</h1>
        {edition?.theme && <p className="m-0 mt-1 text-[17px] text-muted">{edition.theme}</p>}
      </header>
      {stands.length === 0 && <p className="m-0 rounded-2xl border border-hair bg-white p-8 text-center text-muted">עוד אין ביתנים מוכנים.</p>}
      {[...halls].map(([hallNo, inHall]) => (
        <section key={hallNo}>
          <h2 className="m-0 mb-3 text-[21px] font-extrabold text-navy">
            אולם <span className="tnum">{hallNo}</span>
          </h2>
          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {inHall.map((stand) => (
              <li key={stand.id}>
                <Link href={`/app/expo/stands/${stand.id}`} className="flex h-full items-center gap-3.5 rounded-2xl border border-hair bg-white p-4 hover:border-wood">
                  <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-hair bg-white p-1 text-muted">
                    {stand.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={stand.logoUrl} alt="" loading="lazy" className="h-full w-full object-contain" />
                    ) : (
                      <Building2 size={26} aria-hidden />
                    )}
                  </span>
                  <span className="grid min-w-0 flex-1">
                    <b className="break-words text-[17px] leading-snug text-navy">{stand.name}</b>
                    {stand.tagline && <span className="line-clamp-2 break-words text-[14.5px] text-muted">{stand.tagline}</span>}
                    <span className="tnum text-[13.5px] font-bold text-brand-ink">ביתן {stand.boothNo}</span>
                  </span>
                  {stand.saved && <Bookmark size={19} className="shrink-0 fill-brand text-brand" aria-label="שמור אצלכם" />}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
