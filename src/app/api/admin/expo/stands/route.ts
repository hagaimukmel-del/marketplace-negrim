import { NextRequest, NextResponse } from 'next/server'
import { isAdmin } from '@/lib/admin-auth'
import { getSupabaseAdmin } from '@/lib/supabase-admin'

const UUID = /^[0-9a-f-]{36}$/i

/** The operator moves a stand to another free booth. */
export async function PATCH(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const place = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 999 ? value : null)
  const hallNo = place(body?.hall_no)
  const boothNo = place(body?.booth_no)
  if (typeof body?.id !== 'string' || !UUID.test(body.id) || !hallNo || !boothNo) return NextResponse.json({ error: 'מספר אולם או ביתן לא תקין' }, { status: 400 })

  const { data, error } = await getSupabaseAdmin()
    .from('expo_stands')
    .update({ hall_no: hallNo, booth_no: boothNo, updated_at: new Date().toISOString() })
    .eq('id', body.id)
    .select('id')
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'הביתן הזה תפוס. בחרו מספר פנוי' }, { status: 409 })
    console.error('Expo stand move failed:', error)
    return NextResponse.json({ error: 'השמירה נכשלה' }, { status: 500 })
  }
  if (!data.length) return NextResponse.json({ error: 'הביתן לא נמצא' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
