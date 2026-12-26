import db from "../repository/hotels.repository.js"
import logger from "../../../middleware/logger.js"
import { PAYMENT_FEE_CAP_NGN, paymentFee } from "../../payments/services/payment-fee.js"
import { MainStatusOptions, MarkupOptions, roundDecimal, roundUpAmount, safeParse } from "../../../config/utilities.js"

/**
 * Turns ETG net prices (always requested in USD) into the selling prices shown to a viewer:
 *   1. apply the admin-managed HOTEL markup (Markups table)
 *   2. convert to NGN with the active exchange rate (Rates table) - only for viewers in Nigeria
 *   3. add the payment fee (1.5%, capped at NGN 1,600 or its USD equivalent; modules/payments/services/payment-fee.js),
 *      so every price the guest sees already includes it
 *
 * Amounts paid directly at the hotel (local taxes, deposits, no-show fees) are the
 * hotel's charges in its own currency and are deliberately left untouched.
 */

export const SUPPLIER_CURRENCY = "USD"
const NIGERIA_CODES = ["ng", "nga", "ngn"]

export function isNigerianViewer(viewerCountry) {
    return NIGERIA_CODES.includes(String(viewerCountry ?? "").toLowerCase())
}

/**
 * @param {string|null|undefined} viewerCountry - ISO country code of the visitor (from the frontend geolocation)
 */
export async function getHotelPricing(viewerCountry) {
    const isNigeria = isNigerianViewer(viewerCountry)
    const [rate, markup] = await Promise.all([
        // Also for USD viewers: the payment fee cap is NGN 1,600 converted at this rate
        db.Rates.findOne({ where: { status: MainStatusOptions.true } }),
        db.Markups.findOne({ where: { tag: MarkupOptions.hotel, status: MainStatusOptions.true } }),
    ])

    // Rate quotes are stored as [{ quote: "USD", value: <NGN per 1 USD> }]
    const quotes = rate ? safeParse(rate.quotes) : []
    const ngnPerUsd = Number((Array.isArray(quotes) ? quotes : []).find((item) => item.quote === SUPPLIER_CURRENCY)?.value)
    const convert = isNigeria && ngnPerUsd > 0
    if (isNigeria && !convert) {
        logger.warn("[hotels] no active USD exchange rate configured; showing hotel prices in USD to a Nigerian viewer")
    }

    return {
        currency: convert ? "NGN" : SUPPLIER_CURRENCY,
        exchangeRate: convert ? ngnPerUsd : 1,
        ngnPerUsd: ngnPerUsd > 0 ? ngnPerUsd : 0,
        markup: markup
            ? { type: markup.discountType, value: Number(markup.discountValue) || 0 }
            : null,
    }
}

/**
 * Selling price for a net supplier amount (USD), split into the room price and the payment fee.
 * FIXED markups are a flat USD amount per stay. Returns null for a missing amount.
 */
export function sellingBreakdown(netAmount, pricing) {
    if (netAmount === null || netAmount === undefined || !Number.isFinite(netAmount)) return null
    const markup = pricing.markup
    let amount = netAmount
    if (markup) {
        const markupAmount = markup.type === "FIXED" ? markup.value : (netAmount * markup.value) / 100
        amount = netAmount + markupAmount
    }
    const room = roundUpAmount(amount * pricing.exchangeRate)
    const fee = paymentFee({ amount: room, currency: pricing.currency, ngnPerUsd: pricing.ngnPerUsd })
    return { room, fee, total: room + fee.amount }
}

/** What the guest pays for a net supplier amount: room price plus payment fee */
export const sellingAmount = (netAmount, pricing) => sellingBreakdown(netAmount, pricing)?.total ?? null

// Amounts derived from the total (nightly breakdown, cancellation fees) keep the same proportion
const scaleWith = (value, netTotal, sellingTotal) => {
    if (value === null || value === undefined || !netTotal) return value ?? null
    return roundDecimal((value * sellingTotal) / netTotal, 2)
}

function pricePayment(payment, pricing) {
    if (!payment) return payment
    if (payment.show_currency && payment.show_currency !== SUPPLIER_CURRENCY) {
        logger.warn(`[hotels] unexpected supplier currency ${payment.show_currency}; price left unconverted`)
        return payment
    }
    const net = payment.show_amount
    const breakdown = sellingBreakdown(net, pricing)
    const selling = breakdown?.total ?? null
    return {
        ...payment,
        // Shown on checkout as "Room" + "Payment fee"; amount/show_amount are the total
        room_amount: breakdown?.room ?? null,
        // cap_ngn: the fee is capped at NGN 1,600 (cap = the same cap in the price currency), so labels can say so
        payment_fee: breakdown ? { percent: breakdown.fee.percent, cap: breakdown.fee.cap, cap_ngn: PAYMENT_FEE_CAP_NGN, amount: breakdown.fee.amount } : null,
        // The contract (net) amount is internal and never exposed to viewers
        amount: selling,
        currency: pricing.currency,
        show_amount: selling,
        show_currency: pricing.currency,
        cancellation_policies: payment.cancellation_policies.map((policy) => ({
            ...policy,
            amount_show: scaleWith(policy.amount_show, net, selling),
            amount_charge: scaleWith(policy.amount_charge, net, selling),
        })),
    }
}

/** Applies pricing to a normalised rate (see rate-normalizer.js) */
export function priceRate(rate, pricing) {
    const payment = pricePayment(rate.payment, pricing)
    return {
        ...rate,
        payment,
        payment_types: rate.payment_types.map((item) => pricePayment(item, pricing)),
        // Nightly prices are room prices: the payment fee is charged once per booking
        daily_prices: rate.daily_prices.map((value) => scaleWith(value, rate.payment?.show_amount, payment?.room_amount)),
    }
}

/** Applies pricing to a search summary hotel (see summariseSerpHotel) */
export function priceSerpHotel(hotel, pricing) {
    return {
        ...hotel,
        min_price: sellingAmount(hotel.min_price, pricing),
        currency: pricing.currency,
        rates: hotel.rates.map((rate) => ({
            ...rate,
            payment: { ...rate.payment, show_amount: sellingAmount(rate.payment.show_amount, pricing), show_currency: pricing.currency },
        })),
    }
}
