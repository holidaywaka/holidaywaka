import db from "../repository/dashboard.repository.js"
import { MainStatusOptions, MarkupOptions, ServerTransactionStatusOptions, TransactionTypes } from "../../../config/utilities.js"

/**
 * Shared building blocks for the admin dashboard and insights.
 * A "business line" is what the business sells; transactions are mapped onto one by txType.
 */

export const BUSINESS_LINES = [
    { key: "hotels", label: "Hotels", txTypes: ["HOTEL"], markupTag: MarkupOptions.hotel },
    { key: "packages", label: "Holiday packages", txTypes: [TransactionTypes.trip], markupTag: MarkupOptions.package },
    { key: "visa", label: "Visa", txTypes: [TransactionTypes.visa], markupTag: MarkupOptions.visa },
    // Chauffeur bookings are iWay transfers priced with the airport transfer markup
    { key: "transfers", label: "Airport transfers", txTypes: [TransactionTypes.transfer, TransactionTypes.chauffeur], markupTag: MarkupOptions.airport },
]

export const lineForTxType = (txType) => BUSINESS_LINES.find((line) => line.txTypes.includes(txType)) ?? null

export const PAID_STATUSES = [ServerTransactionStatusOptions.paid]
export const AWAITING_STATUSES = [ServerTransactionStatusOptions.pending, ServerTransactionStatusOptions.submitted, ServerTransactionStatusOptions.part_paid]

const chargeOf = (tx) => (tx.charge && !Array.isArray(tx.charge) ? tx.charge : {})

/** An amount in the transaction's charge currency, in NGN (USD converted with the rate stored on the transaction) */
function toNaira(charge, amount) {
    const currency = String(charge.currency ?? "NGN").toUpperCase()
    if (currency === "NGN" || currency === "NG") return amount
    const rate = Number(charge.rate)
    return rate > 0 ? amount * rate : amount
}

/** What the customer was charged, in NGN */
export function chargeInNaira(tx) {
    const charge = chargeOf(tx)
    return toNaira(charge, Number(charge.amount ?? tx.amount) || 0)
}

/** Active markup per business line, used when a transaction did not record its own */
export async function currentMarkups() {
    const markups = await db.Markups.findAll({ where: { status: MainStatusOptions.true }, raw: true })
    return Object.fromEntries(BUSINESS_LINES.map((line) => {
        const markup = markups.find((item) => item.tag === line.markupTag)
        // VAT is no longer part of the markup, so estimates use the margin alone
        return [line.key, { value: markup ? Number(markup.discountValue) || 0 : 0 }]
    }))
}

/**
 * Splits a charged amount into our margin (markup) and VAT.
 *   Current orders: total = base * (1 + markup / 100) + fee_amount, where fee_amount is the payment fee on
 *   hotels and transfers (1.5% capped at NGN 1,600; not our margin and not VAT). Packages and visas have none.
 *   Older orders: total = base * (1 + (markup + vat) / 100), where charge.vat was a percentage.
 */
export function splitCharge(tx, naira, markups) {
    const charge = chargeOf(tx)
    const recorded = charge.markup_value !== undefined && charge.markup_value !== null
    const line = lineForTxType(tx.txType)
    const markup = recorded ? Number(charge.markup_value) || 0 : markups[line?.key]?.value ?? 0

    if (charge.fee_amount !== undefined && charge.fee_amount !== null) {
        const fee = Math.min(naira, toNaira(charge, Number(charge.fee_amount) || 0))
        return { margin: ((naira - fee) * markup) / (100 + markup), vat: 0, estimated: !recorded }
    }

    const vatPercent = recorded ? Number(charge.vat) || 0 : 0
    const divisor = 100 + markup + vatPercent
    return {
        margin: (naira * markup) / divisor,
        vat: (naira * vatPercent) / divisor,
        estimated: !recorded,
    }
}

/** Loads transactions in a window and enriches them with NGN value, margin and business line */
export async function loadTransactions(where, markups, attributes = []) {
    const rows = await db.Transactions.findAll({
        where,
        attributes: ["id", "txid", "txType", "amount", "charge", "paymentStatus", "paymentType", "tripId", "visaId", "transferId", "createdAt", ...attributes],
        order: [["createdAt", "DESC"]],
    })
    return rows.map((tx) => {
        const naira = chargeInNaira(tx)
        const split = splitCharge(tx, naira, markups)
        return {
            id: tx.id,
            txid: tx.txid,
            txType: tx.txType,
            line: lineForTxType(tx.txType)?.key ?? null,
            paymentStatus: tx.paymentStatus,
            paymentType: tx.paymentType,
            tripId: tx.tripId,
            visaId: tx.visaId,
            transferId: tx.transferId,
            createdAt: tx.createdAt,
            naira,
            margin: split.margin,
            vat: split.vat,
            marginEstimated: split.estimated,
            isPaid: PAID_STATUSES.includes(tx.paymentStatus),
            isAwaiting: AWAITING_STATUSES.includes(tx.paymentStatus),
        }
    })
}
