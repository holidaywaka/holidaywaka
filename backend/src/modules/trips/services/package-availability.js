import dayjs from "dayjs"

/**
 * When a package can be shown and booked publicly.
 *   - A package is expired once its end date has passed (it stays visible through the end date itself).
 *   - Its active months run from its start month (or the current month, if it already started) to its end month,
 *     so a package from August to December matches a search for November.
 * Dates are stored as strings (YYYY-MM-DD); anything unparsable is treated as "no date".
 */

const parse = (value) => {
    if (!value) return null
    const date = dayjs(value)
    return date.isValid() ? date : null
}

/** True once the package's end date is before today */
export function isPackageExpired(trip, now = dayjs()) {
    const end = parse(trip?.endDate)
    return Boolean(end) && end.endOf("day").isBefore(now)
}

/**
 * Month names ("November") the package can still be travelled in, in calendar order from now.
 * A package without an end date is active in its start month only; one without any date in none.
 */
export function activeMonths(trip, now = dayjs()) {
    const start = parse(trip?.startDate)
    const end = parse(trip?.endDate) ?? start
    if (!start || !end || isPackageExpired(trip, now)) return []
    let cursor = (start.isBefore(now) ? now : start).startOf("month")
    const last = end.startOf("month")
    const months = []
    // A year covers every month name; longer ranges add nothing new
    while (!cursor.isAfter(last) && months.length < 12) {
        months.push(cursor.format("MMMM"))
        cursor = cursor.add(1, "month")
    }
    return months
}

const sameText = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase()

/** True when the package is active in the given month name (case-insensitive) */
export const isActiveInMonth = (trip, month, now = dayjs()) => activeMonths(trip, now).some((item) => sameText(item, month))
