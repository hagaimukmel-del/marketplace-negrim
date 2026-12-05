import { describe, expect, it } from 'vitest'
import { BUSINESS_PLACEHOLDER, DEFAULT_WELCOME, fillWelcome, maySendAgain, welcomeStatusOf } from './welcome-rules'

describe('fillWelcome', () => {
  it('puts the business name in every placeholder', () => {
    const filled = fillWelcome({ subject: `שלום ${BUSINESS_PLACEHOLDER}`, body: `${BUSINESS_PLACEHOLDER} ו-${BUSINESS_PLACEHOLDER}` }, 'נגריית כהן')
    expect(filled).toEqual({ subject: 'שלום נגריית כהן', body: 'נגריית כהן ו-נגריית כהן' })
  })

  it('leaves a template without a placeholder alone', () => {
    expect(fillWelcome({ subject: 'א', body: 'ב' }, 'x')).toEqual({ subject: 'א', body: 'ב' })
  })

  it('default texts offer nothing for sale, so they stay a service message', () => {
    for (const side of ['carpenter', 'supplier'] as const) {
      const { subject, body } = DEFAULT_WELCOME[side]
      expect(subject).not.toMatch(/פרסומת|מבצע|הנחה/)
      expect(body).not.toMatch(/מבצע|הנחה|קופון/)
      expect(body).toContain(BUSINESS_PLACEHOLDER)
    }
  })
})

describe('welcomeStatusOf', () => {
  const mail = (status: string, opened: string | null = null) => ({ status, opened_at: opened })

  it('is waiting with no row or a pending one', () => {
    expect(welcomeStatusOf(null, null)).toBe('waiting')
    expect(welcomeStatusOf({ status: 'pending' }, null)).toBe('waiting')
  })

  it('is skipped when the operator skipped', () => {
    expect(welcomeStatusOf({ status: 'skipped' }, null)).toBe('skipped')
  })

  it('follows the mail once sent', () => {
    const row = { status: 'sent' }
    expect(welcomeStatusOf(row, mail('pending'))).toBe('queued')
    expect(welcomeStatusOf(row, mail('sending'))).toBe('queued')
    expect(welcomeStatusOf(row, mail('sent'))).toBe('sent')
    expect(welcomeStatusOf(row, mail('delivered'))).toBe('delivered')
    expect(welcomeStatusOf(row, mail('delivered', '2026-12-05T10:00:00Z'))).toBe('opened')
    expect(welcomeStatusOf(row, mail('bounced'))).toBe('bounced')
    expect(welcomeStatusOf(row, mail('failed'))).toBe('failed')
  })

  it('a bounce wins over an open', () => {
    expect(welcomeStatusOf({ status: 'sent' }, mail('bounced', '2026-12-05T10:00:00Z'))).toBe('bounced')
  })

  it('an approved welcome without its mail counts as failed, so it can be sent again', () => {
    expect(welcomeStatusOf({ status: 'sent' }, null)).toBe('failed')
    expect(maySendAgain('failed')).toBe(true)
  })

  it('only a failed or bounced mail may be sent again', () => {
    expect(maySendAgain('bounced')).toBe(true)
    for (const status of ['waiting', 'queued', 'sent', 'delivered', 'opened', 'skipped'] as const) {
      expect(maySendAgain(status)).toBe(false)
    }
  })
})
