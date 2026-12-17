import 'server-only'

import { getSupabaseAdmin } from './supabase-admin'
import { isTestName } from './email'
import { queueEmail } from './outbox'
import { ADMIN_MAIL_REPLY_TO } from './admin-mail-rules'
import { adminMessageHtml } from './emails/admin-message'
import { EXPO_BUCKET } from './expo-stand'
import { EXPO_MEDIA_RETENTION_MONTHS, EXPO_PURGE_WARN_DAYS, mediaPurgeDate, purgeStep } from './expo'

/**
 * Stand files are kept EXPO_MEDIA_RETENTION_MONTHS after the edition closes,
 * then deleted (owner, 2026-12-17). Run daily by /api/cron/expo-purge.
 *
 * For each stand of a closed edition: a week before, the supplier is mailed;
 * on the day, its images, videos and catalogues leave storage and expo_media.
 * The stand row, its items and the event counts stay, so reports on past
 * editions still add up. The rules are purgeStep() in lib/expo.ts.
 */

const REMOVE_CHUNK = 100

export interface PurgeRunResult {
  warned: number
  purged: number
  files: number
  failed: number
}

function dateLabel(date: Date): string {
  return date.toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', year: 'numeric' })
}

export function purgeWarningBody(purgeAt: Date): string {
  return [
    `התמונות, הסרטונים והקטלוגים שהעליתם לביתן בתערוכת הנגרות יימחקו ב-${dateLabel(purgeAt)}.`,
    `כך כתוב בנספח הספקים: הקבצים נשמרים ${EXPO_MEDIA_RETENTION_MONTHS} חודשים מסיום התערוכה. אם תרצו לשמור אותם, הורידו אותם מהביתן לפני המועד.`,
    'אם יש שאלה, אפשר להשיב למייל הזה.',
  ].join('\n\n')
}

async function removeFiles(paths: string[]): Promise<boolean> {
  const storage = getSupabaseAdmin().storage.from(EXPO_BUCKET)
  for (let i = 0; i < paths.length; i += REMOVE_CHUNK) {
    const { error } = await storage.remove(paths.slice(i, i + REMOVE_CHUNK))
    if (error) {
      console.error('[expo-purge] storage remove failed:', error.message)
      return false
    }
  }
  return true
}

export async function runExpoPurge(now: Date = new Date()): Promise<PurgeRunResult> {
  const result: PurgeRunResult = { warned: 0, purged: 0, files: 0, failed: 0 }
  const supabase = getSupabaseAdmin()

  // Only an edition whose warning time may have come is looked at.
  const horizon = new Date(now)
  horizon.setUTCMonth(horizon.getUTCMonth() - EXPO_MEDIA_RETENTION_MONTHS)
  horizon.setUTCDate(horizon.getUTCDate() + EXPO_PURGE_WARN_DAYS + 1)
  const { data: editions, error: editionsError } = await supabase
    .from('expo_editions')
    .select('id, closes_at')
    .lt('closes_at', horizon.toISOString())
  if (editionsError || !editions?.length) return result

  for (const edition of editions) {
    const { data: stands, error } = await supabase
      .from('expo_stands')
      .select('id, supplier_id, purge_warned_at, media_purged_at, suppliers(company_name, contact_name, email)')
      .eq('edition_id', edition.id)
      .is('media_purged_at', null)
      .limit(1000)
    if (error) {
      // A database without migration 20261217120000: nothing to do yet.
      console.error('[expo-purge] stands:', error.message)
      continue
    }

    for (const stand of stands ?? []) {
      const step = purgeStep(edition.closes_at, { purgeWarnedAt: stand.purge_warned_at, mediaPurgedAt: stand.media_purged_at }, now)
      if (step === 'warn') {
        const supplier = stand.suppliers
        const { count } = await supabase
          .from('expo_media')
          .select('id', { count: 'exact', head: true })
          .eq('edition_id', edition.id)
          .eq('supplier_id', stand.supplier_id)
        // Nothing to delete: no mail, but the warning counts as given.
        if (count && supplier?.email) {
          const queued = await queueEmail({
            kind: 'expo_purge_warning',
            to: supplier.email,
            subject: 'הקבצים בביתן שלכם בתערוכה יימחקו בעוד שבוע',
            html: adminMessageHtml({
              greetingName: supplier.contact_name || supplier.company_name,
              body: purgeWarningBody(mediaPurgeDate(edition.closes_at)),
              replyTo: ADMIN_MAIL_REPLY_TO,
            }),
            replyTo: ADMIN_MAIL_REPLY_TO,
            isTest: isTestName(supplier.company_name),
          })
          if (!queued) {
            result.failed++
            continue
          }
        }
        await supabase.from('expo_stands').update({ purge_warned_at: now.toISOString() }).eq('id', stand.id)
        result.warned++
      } else if (step === 'purge') {
        const { data: media } = await supabase
          .from('expo_media')
          .select('id, storage_path')
          .eq('edition_id', edition.id)
          .eq('supplier_id', stand.supplier_id)
          .limit(5000)
        const rows = media ?? []
        // Files first: a row left behind can be retried, a file whose row is gone cannot be found again.
        if (rows.length && !(await removeFiles(rows.map((row) => row.storage_path)))) {
          result.failed++
          continue
        }
        if (rows.length) {
          const { error: deleteError } = await supabase.from('expo_media').delete().in('id', rows.map((row) => row.id))
          if (deleteError) {
            console.error('[expo-purge] media rows:', deleteError.message)
            result.failed++
            continue
          }
        }
        await supabase.from('expo_stands').update({ media_purged_at: now.toISOString() }).eq('id', stand.id)
        result.purged++
        result.files += rows.length
      }
    }
  }
  return result
}
