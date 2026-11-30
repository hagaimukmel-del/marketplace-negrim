/**
 * The supplier subscription (CLAUDE.md §5 Revenue model).
 *
 * Owner, 2026-11-03: one plan for every supplier, 350 ₪ a month excl. VAT on
 * an annual agreement of 12 months, 4,200 ₪ a year. It replaces the three
 * tiers by product count (1,300 / 1,900 / 2,400). Billing starts January 2027
 * (may slip) and happens outside the site: nothing here charges anyone. No
 * commission on orders. Since 2026-11-30 only the admin billing report reads
 * these numbers; every public page shows PILOT_FREE_LABEL instead.
 */
export const SUPPLIER_MONTHLY_EXCL_VAT = 350
export const SUPPLIER_AGREEMENT_MONTHS = 12
export const SUPPLIER_ANNUAL_EXCL_VAT = SUPPLIER_MONTHLY_EXCL_VAT * SUPPLIER_AGREEMENT_MONTHS

export const BILLING_STARTS_LABEL = 'ינואר 2027'

/**
 * Owner, 2026-11-30: no price of the site's own (supplier subscription,
 * "מוצר השבוע", the work network) is shown anywhere public until the pilot
 * ends. Every such place says this instead. The numbers above stay for the
 * admin billing report only.
 */
export const PILOT_FREE_LABEL = 'כרגע חינם עד סיום הפיילוט'

/**
 * One week of "מוצר השבוע", excl. VAT (T-024). Snapshotted on each booking, so
 * weeks booked before a price change keep their price. 690 until 2026-11-03,
 * then 95 (owner).
 */
export const PROMO_WEEK_EXCL_VAT = 95
