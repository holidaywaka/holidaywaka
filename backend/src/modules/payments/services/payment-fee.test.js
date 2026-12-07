import { test } from "node:test"
import assert from "node:assert/strict"
import { feeCap, feeChargeFields, paymentFee } from "./payment-fee.js"

test("1.5% below the cap", () => {
    // 1.5% of 50,000 = 750
    assert.deepEqual(paymentFee({ amount: 50000, currency: "NGN" }), { percent: 1.5, cap: 1600, amount: 750 })
})

test("rounds the fee up to whole naira", () => {
    // 1.5% of 1,001 = 15.015 -> 16
    assert.equal(paymentFee({ amount: 1001, currency: "NGN" }).amount, 16)
})

test("capped at 1,600 NGN", () => {
    assert.equal(paymentFee({ amount: 106667, currency: "NGN" }).amount, 1600)
    assert.equal(paymentFee({ amount: 5000000, currency: "NGN" }).amount, 1600)
})

test("dollar prices are capped at the USD equivalent of 1,600 NGN", () => {
    assert.equal(feeCap("USD", 800), 2)
    assert.equal(paymentFee({ amount: 100, currency: "USD", ngnPerUsd: 800 }).amount, 2)
    assert.equal(paymentFee({ amount: 50, currency: "USD", ngnPerUsd: 800 }).amount, 1)
    assert.equal(feeCap("USD", 1650), 1)
})

test("no exchange rate: no dollar fee rather than an uncapped one", () => {
    assert.deepEqual(paymentFee({ amount: 100, currency: "USD" }), { percent: 1.5, cap: null, amount: 0 })
})

test("zero amount has no fee", () => {
    assert.equal(paymentFee({ amount: 0, currency: "NGN" }).amount, 0)
})

test("charge fields", () => {
    assert.deepEqual(feeChargeFields({ percent: 1.5, cap: 1600, amount: 750 }), { fee_percent: 1.5, fee_amount: 750, fee_cap: 1600 })
})
