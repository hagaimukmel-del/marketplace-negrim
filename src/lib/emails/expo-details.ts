import 'server-only'

import { siteUrl } from '../email'
import { formatPhone, telUrl } from '../phone'
import { emailLogo } from './brand'

/**
 * "שלחו לי במייל" on a stand in the exhibition: what the stand shows, to the
 * carpentry's own address. No prices, like everything in the exhibition.
 */

const FONT = 'Arial,Helvetica,sans-serif'

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export interface ExpoDetailsEmail {
  standId: string
  supplierName: string
  booth: string | null
  about: string | null
  offer: string | null
  items: { title: string; whatNew: string | null; explainer: string | null }[]
  catalogs: { title: string; url: string }[]
  externalUrl: string | null
  phone: string | null
}

export function expoDetailsSubject(d: ExpoDetailsEmail): string {
  return d.items.length === 1 ? `${d.items[0].title} · ${d.supplierName} בתערוכה` : `${d.supplierName}: הפרטים מהתערוכה`
}

export function expoDetailsHtml(d: ExpoDetailsEmail): string {
  const link = `${siteUrl()}/app/expo/stands/${d.standId}`
  const tel = telUrl(d.phone)
  const anchor = (href: string, label: string) => `<a href="${escapeHtml(href)}" style="color:#047857;font-weight:bold">${escapeHtml(label)}</a>`
  const items = d.items
    .map(
      (item) => `
          <div style="margin-top:14px;border-top:1px solid #e7e5e4;padding-top:12px">
            <div style="font:bold 16px ${FONT}">${escapeHtml(item.title)}</div>
            ${item.whatNew ? `<div style="color:#92400e;padding-top:2px">${escapeHtml(item.whatNew)}</div>` : ''}
            ${item.explainer ? `<div style="color:#57534e;padding-top:4px;white-space:pre-wrap">${escapeHtml(item.explainer)}</div>` : ''}
          </div>`
    )
    .join('')
  return `
<div dir="rtl" style="background:#fafaf9;padding:24px 12px;font:14px/1.6 ${FONT};color:#1c1917">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto">
    <tr><td>
      <div style="text-align:center;padding-bottom:16px">
        ${emailLogo()}
        <div style="font:bold 22px ${FONT};padding-top:14px">הפרטים שביקשתם מהתערוכה</div>
      </div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #e7e5e4;border-radius:12px">
        <tr><td style="padding:16px">
          <div style="font:bold 18px ${FONT}">${escapeHtml(d.supplierName)}</div>
          ${d.booth ? `<div style="color:#57534e">${escapeHtml(d.booth)}</div>` : ''}
          ${d.about ? `<div style="padding-top:8px;white-space:pre-wrap">${escapeHtml(d.about)}</div>` : ''}
          ${d.offer ? `<div style="margin-top:12px;background:#fdf1e1;border-radius:8px;padding:12px"><strong>הצעה מיוחדת לתערוכה:</strong> ${escapeHtml(d.offer)}</div>` : ''}
          ${items}
          ${d.catalogs.length ? `<div style="margin-top:14px;border-top:1px solid #e7e5e4;padding-top:12px"><strong>קטלוגים</strong><br>${d.catalogs.map((c) => anchor(c.url, c.title)).join('<br>')}</div>` : ''}
          ${d.externalUrl ? `<div style="padding-top:12px">${anchor(d.externalUrl, 'לאתר הספק')}</div>` : ''}
          ${tel ? `<div style="padding-top:12px">טלפון: ${anchor(tel, formatPhone(d.phone) ?? '')}</div>` : ''}
        </td></tr>
      </table>
      <div style="text-align:center;padding-top:16px">
        <a href="${link}" style="display:inline-block;background:#047857;color:#ffffff;text-decoration:none;font:bold 15px ${FONT};padding:12px 18px;border-radius:10px">חזרה לביתן</a>
      </div>
      <div style="text-align:center;color:#78716c;font-size:12px;padding-top:14px">ביקשתם את המייל הזה מהביתן. פרטי הנגרייה שלכם הועברו לספק הזה בלבד.</div>
    </td></tr>
  </table>
</div>`
}
