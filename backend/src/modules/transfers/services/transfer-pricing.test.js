import { test } from "node:test"
import assert from "node:assert/strict"
import { activeRate, transferCharge } from "./transfer-pricing.js"

test("Nigerian visitors pay NGN at the active rate, plus the payment fee", () => {
    const pricing = transferCharge({ isNigerian: true, ngnPerUsd: 1500 })
    assert.equal(pricing.currency, "NGN")
    // $75 -> 112,500 NGN; fee 1.5% = 1,687.5 -> capped at 1,600
    assert.deepEqual(pricing.price(75).fields, { base_amount: 112500, amount: 114100, fee_percent: 1.5, fee_amount: 1600, fee_cap: 1600 })
})

test("other visitors pay the USD price in USD (the bug: it used to be multiplied by the rate)", () => {
    const pricing = transferCharge({ isNigerian: false, ngnPerUsd: 1500 })
    assert.equal(pricing.currency, "USD")
    assert.equal(pricing.convert(75), 75)
    // fee: 1.5% of 75 = 1.125 -> 2, cap = round(1600/1500) = $1
    assert.deepEqual(pricing.price(75).fields, { base_amount: 75, amount: 76, fee_percent: 1.5, fee_amount: 1, fee_cap: 1 })
})

test("no rate: a Nigerian visitor sees USD rather than a USD figure labelled naira", () => {
    const pricing = transferCharge({ isNigerian: true, ngnPerUsd: 0 })
    assert.equal(pricing.currency, "USD")
    assert.equal(pricing.convert(75), 75)
})

test("fee converts back to USD for supplier-currency totals", () => {
    assert.equal(transferCharge({ isNigerian: true, ngnPerUsd: 1600 }).toSupplierCurrency(1600), 1)
    assert.equal(transferCharge({ isNigerian: false, ngnPerUsd: 1600 }).toSupplierCurrency(1), 1)
})

test("activeRate ignores IsNaira's { value: 1 } fallback", () => {
    assert.equal(activeRate({ getRate: { quote: "USD", value: 1500 } }), 1500)
    assert.equal(activeRate({ getRate: { value: 1 } }), 0)
})
