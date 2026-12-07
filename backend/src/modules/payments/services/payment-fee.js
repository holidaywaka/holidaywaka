import { roundUpAmount } from "../../../config/utilities.js"

/**
 * Payment fee on third-party services (hotels and airport transfers / chauffeur): 1.5% of the price, capped at ₦1,600
 * (dollar prices are capped at the USD equivalent at the active rate, in whole dollars).
 *
 *   - It is part of the price from the first time the customer sees it (search results, hotel page, checkout),
 *     whatever payment method they choose later. Checkout and receipts show it as its own line.
 *   - Packages and visas carry no fee.
 *   - Whole units, like every customer-facing price, so the gateway charges exactly what was shown.
 *
 * PAYMENT_FEE_PERCENT / PAYMENT_FEE_CAP_NGN override the defaults without a code change.
 */
const envNumber = (name, fallback) => {
    const raw = process.env[name]
    const value = Number(raw)
    return raw !== undefined && raw !== "" && Number.isFinite(value) && value >= 0 ? value : fallback
}

export const PAYMENT_FEE_PERCENT = envNumber("PAYMENT_FEE_PERCENT", 1.5)
export const PAYMENT_FEE_CAP_NGN = envNumber("PAYMENT_FEE_CAP_NGN", 1600)

const isNaira = (currency) => ["NGN", "NG"].includes(String(currency ?? "NGN").toUpperCase())

/**
 * The fee cap in the price currency (whole units), or null when a dollar cap can't be worked out (no exchange rate).
 * @param {string} currency - NGN or USD
 * @param {number} ngnPerUsd - active exchange rate, needed for USD only
 */
export function feeCap(currency, ngnPerUsd) {
    if (isNaira(currency)) return PAYMENT_FEE_CAP_NGN
    const rate = Number(ngnPerUsd)
    if (!(rate > 0)) return null
    // Nearest whole dollar (the gateway charges whole units), never below $1
    return Math.max(1, Math.round(PAYMENT_FEE_CAP_NGN / rate))
}

/**
 * Fee for a price in the customer's currency.
 * Without an exchange rate a dollar fee can't be capped, so none is charged rather than an uncapped one.
 * @returns {{ percent: number, cap: number|null, amount: number }}
 */
export function paymentFee({ amount, currency, ngnPerUsd }) {
    const base = Number(amount) || 0
    const cap = feeCap(currency, ngnPerUsd)
    if (cap === null || !(base > 0)) return { percent: PAYMENT_FEE_PERCENT, cap, amount: 0 }
    return { percent: PAYMENT_FEE_PERCENT, cap, amount: Math.min(roundUpAmount((base * PAYMENT_FEE_PERCENT) / 100), cap) }
}

/** Fields recorded on Transaction.charge (and transfer.charge) so checkout, receipts and reports show the fee */
export const feeChargeFields = (fee) => ({ fee_percent: fee.percent, fee_amount: fee.amount, fee_cap: fee.cap })
