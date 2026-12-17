import 'server-only'

import { siteUrl } from '../email'
import { emailLogo, supplierTermsBlock } from './brand'

/**
 * The two messages a supplier application should produce, and until now did
 * not: an acknowledgement to whoever applied, and a nudge to the operator.
 *
 * Registering and hearing nothing reads as a form that swallowed your details.
 * A supplier is a business deciding whether to trust a marketplace with their
 * price list; silence at the first interaction is an expensive answer.
 *
 * Tables and inline styles, because that is what mail clients render.
 */

const FONT = 'Arial,Helvetica,sans-serif'

export interface SupplierApplication {
  companyName: string
  businessId: string
  contactName: string | null
  phone: string | null
  email: string | null
  city: string | null
  sellsNote: string | null
  /** Where the applicant came from (`?ref=` / utm), operator's email only. */
  source?: string | null
  /** Signed up at /expo/exhibit: for the exhibition only, hidden from the site. */
  expoOnly?: boolean
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function shell(inner: string): string {
  return `
<div dir="rtl" style="background:#fafaf9;padding:24px 12px;font:14px/1.6 ${FONT};color:#1c1917">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto">
    <tr><td>
      <div style="text-align:center;padding-bottom:16px">
        ${emailLogo()}
      </div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #e7e5e4;border-radius:12px">
        <tr><td style="padding:20px">${inner}</td></tr>
      </table>
    </td></tr>
  </table>
</div>`
}

/** To the applicant. Says what happens next and does not promise a date. */
export function applicationReceivedSubject(application?: SupplierApplication): string {
  return application?.expoOnly
    ? 'קיבלנו את ההרשמה שלכם לתערוכה — שוק הנגרים'
    : 'קיבלנו את בקשת ההצטרפות שלכם — שוק הנגרים'
}

export function applicationReceivedHtml(application: SupplierApplication): string {
  if (application.expoOnly) {
    return shell(`
    <div style="font:bold 20px ${FONT}">ההרשמה לתערוכה התקבלה</div>
    <p style="margin:12px 0 0">
      שלום${application.contactName ? ' ' + escapeHtml(application.contactName) : ''}, קיבלנו את
      ההרשמה של <strong>${escapeHtml(application.companyName)}</strong> כמציגים בתערוכת הנגרות.
    </p>
    <p style="margin:12px 0 0;color:#57534e">
      כל מציג מאושר ידנית. אחרי האישור יגיע למייל הזה קישור כניסה לביתן שלכם, ושם מעלים
      לוגו, כמה מילים על העסק, תמונות, סרטון וקטלוגים. ההשתתפות כרגע חינם עד סיום הפיילוט.
    </p>
    <p style="margin:12px 0 0;color:#57534e">
      ההרשמה היא לתערוכה בלבד: העסק לא יופיע בקטלוג של האתר, אלא אם תבקשו.
    </p>
    ${supplierTermsBlock()}
    <p style="margin:16px 0 0;font-size:13px;color:#78716c">
      אפשר להשיב למייל הזה בכל שאלה.
    </p>`)
  }
  return shell(`
    <div style="font:bold 20px ${FONT}">הבקשה שלכם התקבלה</div>
    <p style="margin:12px 0 0">
      שלום${application.contactName ? ' ' + escapeHtml(application.contactName) : ''}, קיבלנו את
      בקשת ההצטרפות של <strong>${escapeHtml(application.companyName)}</strong>.
    </p>
    <p style="margin:12px 0 0;color:#57534e">
      כל ספק מאושר ידנית לפני שהמוצרים שלו עולים לקטלוג. נעבור על הפרטים ונחזור אליכם —
      אם משהו חסר, נתקשר.
    </p>
    ${supplierTermsBlock()}
    <p style="margin:16px 0 0;font-size:13px;color:#78716c">
      אפשר להשיב למייל הזה בכל שאלה.
    </p>`)
}

/** To the operator. Everything needed to decide, without opening the console. */
export function newApplicationSubject(application: SupplierApplication): string {
  return application.expoOnly
    ? `מציג חדש לתערוכה בלבד: ${application.companyName}`
    : `ספק חדש נרשם: ${application.companyName}`
}

export function newApplicationHtml(application: SupplierApplication): string {
  const row = (label: string, value: string | null) =>
    value
      ? `<tr>
           <td style="padding:4px 0;color:#78716c;white-space:nowrap">${label}</td>
           <td style="padding:4px 0 4px 12px;font-weight:bold">${escapeHtml(value)}</td>
         </tr>`
      : ''

  return shell(`
    <div style="font:bold 20px ${FONT}">${application.expoOnly ? 'מציג חדש לתערוכה בלבד ממתין לאישור' : 'ספק חדש ממתין לאישור'}</div>
    ${
      application.expoOnly
        ? `<p style="margin:8px 0 0;color:#57534e">נרשם דרך עמוד המציגים. מוסתר מהאתר; אחרי האישור ייכנס ישר לעורך הביתן.</p>`
        : ''
    }
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:14px;font:14px ${FONT}">
      ${row('חברה', application.companyName)}
      ${row('ח.פ', application.businessId)}
      ${row('איש קשר', application.contactName)}
      ${row('טלפון', application.phone)}
      ${row('מייל', application.email)}
      ${row('עיר', application.city)}
      ${row('הגיע מ', application.source ?? null)}
    </table>
    ${
      application.sellsNote
        ? `<p style="margin:14px 0 0;background:#fafaf9;border-radius:8px;padding:12px;color:#44403c">
             <strong style="display:block;color:#78716c;font-size:12px">${application.expoOnly ? 'מה יציגו' : 'מה הם מוכרים'}</strong>
             ${escapeHtml(application.sellsNote)}
           </p>`
        : ''
    }
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px">
      <tr><td align="center">
        <a href="${siteUrl()}/admin/suppliers" style="display:block;background:#047857;color:#ffffff;text-decoration:none;font:bold 16px ${FONT};padding:14px;border-radius:10px;text-align:center">
          למסך הספקים
        </a>
      </td></tr>
    </table>`)
}
