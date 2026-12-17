import type { MailAudience } from './admin-mail-rules'
import { PILOT_FREE_LABEL } from './supplier-plans'

/**
 * The ready texts for "שלח הודעה לקבוצה" on /admin/expo-survey, one per answer
 * of the supplier survey (owner, 2026-12-17). The operator edits them before
 * sending. They speak about the exhibition only, which is what the
 * respondents agreed to be contacted about, and they quote no price: the
 * pilot is free ("כרגע חינם עד סיום הפיילוט"). "שלום <שם>," is added by the
 * mail itself.
 */
export function surveyGroupTemplates(signupUrl: string): Partial<Record<MailAudience, { subject: string; body: string }>> {
  return {
    expo_survey_yes: {
      subject: 'ההרשמה למציגים בתערוכת הנגרות נפתחה',
      body: [
        'תודה שעניתם "כן" בסקר על תערוכת הנגרות.',
        'ההרשמה למציגים נפתחה. נרשמים בקישור הבא, ואחרי שנאשר תקבלו ביתן משלכם: לוגו, כמה מילים על העסק, תמונות, סרטונים וקטלוגים, ודרך ישירה לנגריות לפנות אליכם.',
        signupUrl,
        `ההשתתפות ${PILOT_FREE_LABEL}.`,
        'שאלות? אפשר להשיב למייל הזה.',
      ].join('\n\n'),
    },
    expo_survey_maybe: {
      subject: 'תערוכת הנגרות: מה כלול ואיך מצטרפים',
      body: [
        'תודה שעניתם "אולי" בסקר על תערוכת הנגרות. כמה מילים כדי שיהיה קל להחליט:',
        'מה כלול: ביתן דיגיטלי משלכם עם לוגו, תמונות, סרטונים וקטלוגים. נגריות רשומות נכנסות לביתן ופונות אליכם ישירות, למשל לבקשת הצעת מחיר. לא צריך להיות זמינים בזמן אמת: עונים כשנוח.',
        'מה לא כלול: אנחנו לא מוכרים ולא גובים כסף בשמכם. העסקה נשארת בינכם לבין הנגרייה.',
        `ההשתתפות ${PILOT_FREE_LABEL}.`,
        `אם תרצו להצטרף, נרשמים כאן:\n${signupUrl}`,
        'ואם משהו עוצר אתכם, נשמח לשמוע. אפשר להשיב למייל הזה.',
      ].join('\n\n'),
    },
    expo_survey_no: {
      subject: 'תודה על התשובה לסקר תערוכת הנגרות',
      body: [
        'תודה שמצאתם זמן לענות על הסקר על תערוכת הנגרות.',
        'נשמח לשמוע מה היה גורם לכם לשקול מחדש. מספיק משפט אחד בתשובה למייל הזה.',
      ].join('\n\n'),
    },
  }
}
