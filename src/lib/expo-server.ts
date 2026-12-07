import 'server-only'

import { getSupabaseAdmin } from '@/lib/supabase-admin'

export const EXPO_DOOR_SWITCH = 'expo_door'

/**
 * Whether the exhibition's door is open: its link in the carpenters' menu and
 * /app/expo itself. The operator opens and closes it with one button in
 * /admin/expo (owner, 2026-12-07: the door shows only while an edition runs).
 * Off by default, and off when the switch cannot be read (a database without
 * the expo migration), so a problem here never opens the door by accident.
 */
export async function expoDoorOpen(): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('site_switches')
    .select('is_on')
    .eq('key', EXPO_DOOR_SWITCH)
    .maybeSingle()
  if (error || !data) return false
  return data.is_on === true
}

/** Open or close the door. Callers check isAdmin() first. */
export async function setExpoDoor(open: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await getSupabaseAdmin()
    .from('site_switches')
    .upsert({ key: EXPO_DOOR_SWITCH, is_on: open, updated_at: new Date().toISOString() })
  return error ? { ok: false, error: error.message } : { ok: true }
}
