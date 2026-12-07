import { test } from "node:test"
import assert from "node:assert/strict"
import dayjs from "dayjs"
import { assertVisaLeadTime } from "./package-pricing.js"

const now = dayjs("2026-12-07")
const check = (trip, date) => {
    try { assertVisaLeadTime(trip, date, now); return "ok" } catch (error) { return error.message }
}

test("group packages stay bookable after departure (they close at their end date)", () => {
    assert.equal(check({ tripType: "GROUP" }, "2026-12-01"), "ok")
    assert.equal(check({ tripType: "GROUP", visaRequired: true, visaProcessingDays: 10 }, "2026-12-01"), "ok")
})

test("private trips need a travel date after today", () => {
    assert.match(check({ tripType: "PRIVATE" }, "2026-12-07"), /after today/)
    assert.equal(check({ tripType: "PRIVATE" }, "2026-12-08"), "ok")
})

test("private trips still need the visa lead time", () => {
    assert.match(check({ tripType: "PRIVATE", visaRequired: true, visaProcessingDays: 10 }, "2026-12-10"), /10 working days/)
    assert.equal(check({ tripType: "PRIVATE", visaRequired: true, visaProcessingDays: 10 }, "2027-01-10"), "ok")
})
