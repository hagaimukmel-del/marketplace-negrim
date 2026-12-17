import { describe, expect, it } from 'vitest'
import {
  BODY_MAX,
  SUBJECT_MAX,
  bodyToHtml,
  broadcastKey,
  checkDraft,
  MAIL_AUDIENCES,
  isMailAudience,
  isMarketingMailing,
  isSurveyMailAudience,
  maySurveyRespondentBeMailed,
  surveyAnswerOf,
  mailStatusLabel,
  mailSubject,
  mayMail,
  maySupplierBroadcast,
  offerWordsIn,
  tallyMailing,
} from './admin-mail-rules'

describe('checkDraft', () => {
  it('trims and accepts a subject and a body', () => {
    expect(checkDraft({ subject: '  עדכון   מחירים ', body: '\nשלום\r\nעולם\n' })).toEqual({
      ok: true,
      draft: { subject: 'עדכון מחירים', body: 'שלום\nעולם' },
    })
  })

  it('refuses a missing or too long subject or body', () => {
    expect(checkDraft({ subject: '', body: 'x' }).ok).toBe(false)
    expect(checkDraft({ subject: 'x', body: '   ' }).ok).toBe(false)
    expect(checkDraft({ subject: 'x'.repeat(SUBJECT_MAX + 1), body: 'x' }).ok).toBe(false)
    expect(checkDraft({ subject: 'x', body: 'x'.repeat(BODY_MAX + 1) }).ok).toBe(false)
    expect(checkDraft({ subject: 5, body: null }).ok).toBe(false)
  })
})

describe('mailSubject', () => {
  it('puts "פרסומת:" first on advertising, once', () => {
    expect(mailSubject('מבצע חורף', true)).toBe('פרסומת: מבצע חורף')
    expect(mailSubject('פרסומת: מבצע חורף', true)).toBe('פרסומת: מבצע חורף')
  })

  it('leaves an operational subject alone', () => {
    expect(mailSubject('עדכון תנאים', false)).toBe('עדכון תנאים')
  })
})

describe('isMarketingMailing', () => {
  it('treats every mailing to carpentries as advertising', () => {
    expect(isMarketingMailing('carpenters', false)).toBe(true)
  })

  it('treats a supplier mailing as advertising only when marked', () => {
    expect(isMarketingMailing('suppliers', false)).toBe(false)
    expect(isMarketingMailing('suppliers', true)).toBe(true)
  })
})

describe('bodyToHtml', () => {
  it('escapes the text and keeps paragraphs and line breaks', () => {
    const html = bodyToHtml('שלום <b>\nשורה שנייה\n\nפסקה "שנייה"')
    expect(html).toContain('שלום &lt;b&gt;<br>שורה שנייה')
    expect(html).toContain('פסקה &quot;שנייה&quot;')
    expect(html.match(/<p /g)).toHaveLength(2)
  })
})

describe('broadcastKey', () => {
  const hash = (text: string) => String(text.length)

  it('is the same for the same message on the same Israeli day', () => {
    const draft = { subject: 'a', body: 'b' }
    const morning = broadcastKey('suppliers', draft, new Date('2026-11-09T06:00:00Z'), hash)
    const evening = broadcastKey('suppliers', draft, new Date('2026-11-09T20:00:00Z'), hash)
    expect(morning).toBe(evening)
  })

  it('differs by audience and by day', () => {
    const draft = { subject: 'a', body: 'b' }
    const at = new Date('2026-11-09T06:00:00Z')
    expect(broadcastKey('suppliers', draft, at, hash)).not.toBe(broadcastKey('carpenters', draft, at, hash))
    // 22:30 UTC is already the next day in Israel.
    expect(broadcastKey('suppliers', draft, new Date('2026-11-09T22:30:00Z'), hash)).not.toBe(broadcastKey('suppliers', draft, at, hash))
  })
})

describe('maySupplierBroadcast', () => {
  it('takes approved suppliers with an address only', () => {
    expect(maySupplierBroadcast({ status: 'approved', email: 'a@b.co' })).toBe(true)
    expect(maySupplierBroadcast({ status: 'pending', email: 'a@b.co' })).toBe(false)
    expect(maySupplierBroadcast({ status: 'approved', email: null })).toBe(false)
    expect(maySupplierBroadcast({ status: 'approved', email: 'none' })).toBe(false)
  })
})

describe('the service message to every carpentry', () => {
  it('is a known audience', () => {
    expect(isMailAudience('carpenters_all')).toBe(true)
    expect(isMailAudience('everyone')).toBe(false)
  })

  it('is never advertising, even if marked', () => {
    expect(isMarketingMailing('carpenters_all', false)).toBe(false)
    expect(isMarketingMailing('carpenters_all', true)).toBe(false)
    expect(isMarketingMailing('carpenters', false)).toBe(true)
  })

  it('needs the operator to confirm it is a service message', () => {
    expect(mayMail('carpenters_all', false)).toBe(false)
    expect(mayMail('carpenters_all', true)).toBe(true)
    expect(mayMail('suppliers', false)).toBe(true)
    expect(mayMail('carpenters', false)).toBe(true)
  })

  it('flags words that sound like an offer', () => {
    expect(offerWordsIn('מבצע חורף: הנחה של 10%')).toEqual(['מבצע', 'הנחה'])
    expect(offerWordsIn('עדכון לתקנון האתר')).toEqual([])
  })
})

describe('tallyMailing', () => {
  it('counts each mail once, and opened on top of delivered or sent', () => {
    const tally = tallyMailing([
      { status: 'pending', opened_at: null },
      { status: 'sending', opened_at: null },
      { status: 'sent', opened_at: null },
      { status: 'sent', opened_at: '2026-12-05T10:00:00Z' },
      { status: 'delivered', opened_at: '2026-12-05T10:00:00Z' },
      { status: 'delivered', opened_at: null },
      { status: 'bounced', opened_at: '2026-12-05T10:00:00Z' },
      { status: 'failed', opened_at: null },
    ])
    expect(tally).toEqual({ total: 8, waiting: 2, sent: 2, delivered: 2, opened: 2, bounced: 1, failed: 1 })
  })

  it('is all zero for no mails', () => {
    expect(tallyMailing([]).total).toBe(0)
  })
})

describe('mailStatusLabel', () => {
  it('names each state, a bounce before an open', () => {
    expect(mailStatusLabel('pending', null)).toBe('ממתין')
    expect(mailStatusLabel('sent', null)).toBe('נשלח')
    expect(mailStatusLabel('delivered', null)).toBe('נמסר')
    expect(mailStatusLabel('delivered', '2026-12-05T10:00:00Z')).toBe('נפתח (בערך)')
    expect(mailStatusLabel('bounced', '2026-12-05T10:00:00Z')).toBe('חזר')
    expect(mailStatusLabel('failed', null)).toBe('נכשל')
  })
})

describe('exhibition survey groups (owner, 2026-12-17)', () => {
  const base = { audience: 'supplier', is_test: false, consent_at: '2026-12-10T10:00:00Z', email: 'a@b.co.il' }

  it('are lists of their own, off the communication page', () => {
    expect(isMailAudience('expo_survey_yes')).toBe(true)
    expect(isMailAudience('expo_survey_other')).toBe(false)
    expect(MAIL_AUDIENCES).not.toContain('expo_survey_yes')
    expect(surveyAnswerOf('expo_survey_maybe')).toBe('maybe')
  })

  it('mail only suppliers who ticked consent and left an email', () => {
    expect(maySurveyRespondentBeMailed(base)).toBe(true)
    expect(maySurveyRespondentBeMailed({ ...base, consent_at: null })).toBe(false)
    expect(maySurveyRespondentBeMailed({ ...base, email: null })).toBe(false)
    expect(maySurveyRespondentBeMailed({ ...base, email: 'no-at-sign' })).toBe(false)
    expect(maySurveyRespondentBeMailed({ ...base, audience: 'carpenter' })).toBe(false)
    expect(maySurveyRespondentBeMailed({ ...base, is_test: true })).toBe(false)
  })

  it('are never advertising: the consent was for the exhibition only', () => {
    expect(isMarketingMailing('expo_survey_yes', true)).toBe(false)
    expect(isSurveyMailAudience('expo_survey_no')).toBe(true)
  })
})
