import { test } from "node:test"
import assert from "node:assert/strict"
import dayjs from "dayjs"
import { activeMonths, isActiveInMonth, isPackageExpired } from "./package-availability.js"

const now = dayjs("2026-07-15T10:00:00")

test("a package is expired only after its end date has passed", () => {
    assert.equal(isPackageExpired({ endDate: "2026-07-14" }, now), true)
    assert.equal(isPackageExpired({ endDate: "2026-07-15" }, now), false)
    assert.equal(isPackageExpired({ endDate: "2026-12-31" }, now), false)
    assert.equal(isPackageExpired({ endDate: null }, now), false)
    assert.equal(isPackageExpired({ endDate: "not a date" }, now), false)
})

test("August to December matches every month in between", () => {
    const trip = { startDate: "2026-08-01", endDate: "2026-12-20" }
    assert.deepEqual(activeMonths(trip, now), ["August", "September", "October", "November", "December"])
    assert.equal(isActiveInMonth(trip, "november", now), true)
    assert.equal(isActiveInMonth(trip, "July", now), false)
    assert.equal(isActiveInMonth(trip, "January", now), false)
})

test("months already gone are not offered for a package that has started", () => {
    const trip = { startDate: "2026-05-01", endDate: "2026-09-30" }
    assert.deepEqual(activeMonths(trip, now), ["July", "August", "September"])
    assert.equal(isActiveInMonth(trip, "May", now), false)
})

test("ranges across the new year keep calendar order", () => {
    assert.deepEqual(activeMonths({ startDate: "2026-11-10", endDate: "2027-02-05" }, now), ["November", "December", "January", "February"])
})

test("expired packages and packages without dates have no active months", () => {
    assert.deepEqual(activeMonths({ startDate: "2026-01-01", endDate: "2026-03-01" }, now), [])
    assert.deepEqual(activeMonths({}, now), [])
    assert.deepEqual(activeMonths({ startDate: "2026-09-03" }, now), ["September"])
})

test("long ranges list each month name once", () => {
    assert.equal(activeMonths({ startDate: "2026-08-01", endDate: "2028-08-01" }, now).length, 12)
})
