import cron from "node-cron"
import { Op } from "sequelize"
import db from "../repository/trips.repository.js"
import logger from "../../../middleware/logger.js"
import { MainStatusOptions } from "../../../config/utilities.js"
import { cacheKeys, deleteCache } from "../../../config/cacheConfig.js"
import { isPackageExpired } from "../services/package-availability.js"

/**
 * Deactivates active packages whose end date has passed, so they leave the public site.
 * endDate is a string column, so the date check runs in code (the catalogue is small) rather than in SQL.
 * @returns {Promise<number>} how many packages were deactivated
 */
export async function deactivateExpiredPackages() {
    const active = await db.Trips.findAll({
        where: { status: MainStatusOptions.true, endDate: { [Op.ne]: null } },
        attributes: ["id", "title", "endDate"],
    })
    const expired = active.filter((trip) => isPackageExpired(trip))
    if (!expired.length) return 0

    await db.Trips.update(
        { status: MainStatusOptions.false },
        { where: { id: expired.map((trip) => trip.id), status: MainStatusOptions.true } },
    )
    deleteCache(cacheKeys.trips)
    deleteCache(cacheKeys.trip_filters)
    logger.info(`[packages] deactivated ${expired.length} expired package(s): ${expired.map((trip) => `${trip.title} (ended ${trip.endDate})`).join(", ")}`)
    return expired.length
}

const run = (source) => deactivateExpiredPackages()
    .catch((error) => logger.error(`[packages] expiry check (${source}) failed: ${error.message}`))

function SchedulePackageTripStatus() {
    // On boot, so a restart never leaves an ended package visible until the next run
    db.ready.then(() => run("startup")).catch(() => {})
    // Hourly: packages end at midnight local time; the public listing also hides them in between
    cron.schedule("5 * * * *", () => run("hourly"))
}

export default SchedulePackageTripStatus
