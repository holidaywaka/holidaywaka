import { roundUpAmount } from "../../../config/utilities.js"
import { feeChargeFields, paymentFee } from "../../payments/services/payment-fee.js"

/**
 * iWay prices (transfer offers, chauffeur rent, orders) are in USD, the account currency, whatever currency the
 * request names. Nigerian visitors pay NGN at the active rate; everyone else pays the USD price.
 * Search results and the order both price through here, so what a visitor sees is what they are charged.
 */
export const IWAY_CURRENCY = "USD"

/** The real NGN-per-USD quote from IsNaira's result (its { value: 1 } fallback means "no rate") */
export const activeRate = (isNg) => (isNg?.getRate?.quote === IWAY_CURRENCY ? Number(isNg.getRate.value) || 0 : 0)

/**
 * @param {{ isNigerian: boolean, ngnPerUsd: number }} viewer
 */
export function transferCharge({ isNigerian, ngnPerUsd }) {
    const rate = Number(ngnPerUsd) || 0
    // Without a rate a Nigerian visitor sees the USD price in USD, never a USD figure labelled as naira
    const toNaira = Boolean(isNigerian) && rate > 0
    const currency = toNaira ? "NGN" : IWAY_CURRENCY

    /** A USD supplier amount in the visitor's currency, whole units */
    const convert = (usd) => roundUpAmount(toNaira ? (Number(usd) || 0) * rate : Number(usd) || 0)

    /** Customer price for a USD amount: base + payment fee (1.5%, capped at NGN 1,600) */
    const price = (usd) => {
        const base = convert(usd)
        const fee = paymentFee({ amount: base, currency, ngnPerUsd: rate })
        return { fee, fields: { base_amount: base, amount: base + fee.amount, ...feeChargeFields(fee) } }
    }

    /** The fee back in USD, for amounts kept in the supplier currency */
    const toSupplierCurrency = (amount) => (toNaira ? amount / rate : amount)

    return { currency, rate, convert, price, toSupplierCurrency }
}
