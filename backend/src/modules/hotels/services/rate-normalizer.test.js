import { test } from "node:test"
import assert from "node:assert/strict"
import { findSameRate } from "./rate-normalizer.js"

const payment = (over = {}) => ({
    type: "deposit",
    amount: 100,
    currency: "USD",
    free_cancellation_before: "2027-02-12T23:00:00Z",
    cancellation_policies: [{ start_at: null, end_at: "2027-02-12T23:00:00Z" }, { start_at: "2027-02-12T23:00:00Z", end_at: null }],
    taxes: [{ name: "city_tax", amount: 5, currency: "USD", included_by_supplier: false }],
    ...over,
})
const rate = (over = {}, pay = {}) => ({ book_hash: "h-1", room_name: "Double Room", meal: { value: "breakfast" }, payment_types: [payment(pay)], ...over })
const original = rate()
const paid = { amount: 100, currency: "USD" }

test("same room, meal, cancellation, taxes and price is found", () => {
    assert.equal(findSameRate([rate({ book_hash: "h-new" })], original, "deposit", paid)?.book_hash, "h-new")
})

test("a cheaper identical rate is accepted, a dearer one is not", () => {
    assert.ok(findSameRate([rate({}, { amount: 95 })], original, "deposit", paid))
    assert.equal(findSameRate([rate({}, { amount: 101 })], original, "deposit", paid), null)
})

test("any difference in room, meal, cancellation or hotel taxes is not the same rate", () => {
    const rates = [
        rate({ room_name: "Double Room (city view)" }),
        rate({ meal: { value: "nomeal" } }),
        rate({}, { free_cancellation_before: "2027-02-11T23:00:00Z" }),
        rate({}, { taxes: [] }),
        rate({}, { type: "hotel" }),
    ]
    assert.equal(findSameRate(rates, original, "deposit", paid), null)
})

test("match_hash alone is never enough", () => {
    assert.equal(findSameRate([rate({ match_hash: "m-1", room_name: "Twin Room" })], { ...original, match_hash: "m-1" }, "deposit", paid), null)
})

test("closest price to what was paid wins", () => {
    const found = findSameRate([rate({ book_hash: "a" }, { amount: 80 }), rate({ book_hash: "b" }, { amount: 99 })], original, "deposit", paid)
    assert.equal(found.book_hash, "b")
})

test("the stored rate is priced in the guest currency; the price is checked on the contract amount", () => {
    // What booking.rate holds after our markup: NGN selling prices
    const priced = rate({}, { amount: 165000, currency: "NGN" })
    assert.equal(findSameRate([rate({ book_hash: "h-usd" })], priced, "deposit", paid)?.book_hash, "h-usd")
    assert.equal(findSameRate([rate({}, { currency: "EUR" })], priced, "deposit", paid), null)
})

test("no contract price means no match", () => {
    assert.equal(findSameRate([rate()], original, "deposit", {}), null)
})
