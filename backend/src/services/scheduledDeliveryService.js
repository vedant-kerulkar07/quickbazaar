
import pool from "../config/database.js";

// ======================================
// VALIDATE DATE FORMAT
// ======================================
const isValidDate = (date) => {
    if (
        typeof date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)
    ) {
        return false;
    }

    const parsed = new Date(`${date}T00:00:00.000Z`);

    return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date
    );
};

// ======================================
// GET WEEKDAY
// ======================================
const getWeekday = (date) => {
    const [year, month, day] = date.split("-").map(Number);

    const dateObject = new Date(
        Date.UTC(year, month - 1, day)
    );

    return [
        "sunday",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday"
    ][dateObject.getUTCDay()];
};

// ======================================
// GET SHOP LOCAL DATE AND TIME
// ======================================
const getShopLocalDateTime = (timezone) => {
    const now = new Date();

    const dateParts = new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(now);

    const timeParts = new Intl.DateTimeFormat("en-GB", {
        timeZone: timezone,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
    }).formatToParts(now);

    const getValue = (parts, type) =>
        parts.find(part => part.type === type)?.value;

    return {
        date: `${getValue(dateParts, "year")}-${getValue(dateParts, "month")}-${getValue(dateParts, "day")}`,
        time: `${getValue(timeParts, "hour")}:${getValue(timeParts, "minute")}:${getValue(timeParts, "second")}`
    };
};

// ======================================
// NORMALIZE TIME
// ======================================
const normalizeTime = (time) => {
    if (!time) return null;

    const parts = String(time).split(":");

    return [
        parts[0].padStart(2, "0"),
        parts[1].padStart(2, "0"),
        (parts[2] || "00").padStart(2, "0")
    ].join(":");
};

// ======================================
// CHECK SLOT INSIDE BUSINESS HOURS
// ======================================
const isSlotWithinBusinessHours = (
    slot,
    businessHours
) => {
    if (!businessHours || Boolean(businessHours.is_closed)) {
        return false;
    }

    const openingTime = normalizeTime(
        businessHours.opening_time
    );

    const closingTime = normalizeTime(
        businessHours.closing_time
    );

    const startTime = normalizeTime(slot.start_time);
    const endTime = normalizeTime(slot.end_time);

    if (
        !openingTime ||
        !closingTime ||
        !startTime ||
        !endTime
    ) {
        return false;
    }

    return (
        startTime >= openingTime &&
        endTime <= closingTime &&
        endTime > startTime
    );
};

// ======================================
// CHECK SCHEDULED DELIVERY AVAILABILITY
// ======================================
export const checkScheduledDeliveryAvailability = async (
    shopId,
    slotId,
    deliveryDate
) => {
    // ----------------------------------
    // 1. VALIDATE INPUT
    // ----------------------------------
    const validShopId =
        Number.isInteger(Number(shopId)) &&
        Number(shopId) > 0;

    const validSlotId =
        Number.isInteger(Number(slotId)) &&
        Number(slotId) > 0;

    if (!validShopId || !validSlotId) {
        return {
            available: false,
            reason: "INVALID_SHOP_OR_SLOT_ID"
        };
    }

    shopId = Number(shopId);
    slotId = Number(slotId);

    if (!isValidDate(deliveryDate)) {
        return {
            available: false,
            reason: "INVALID_DELIVERY_DATE"
        };
    }

    // ----------------------------------
    // 2. GET SHOP
    // ----------------------------------
    const [shops] = await pool.execute(
        `SELECT
            id,
            shop_name,
            status,
            timezone,
            availability_mode,
            accepting_orders,
            temporary_closed_until,
            DATE_FORMAT(
                temporary_closed_until,
                '%Y-%m-%d %H:%i:%s'
            ) AS temporary_closed_until_local
         FROM shops
         WHERE id = ?
         LIMIT 1`,
        [shopId]
    );

    if (shops.length === 0) {
        return {
            available: false,
            reason: "SHOP_NOT_FOUND"
        };
    }

    const shop = shops[0];

    // ----------------------------------
    // 3. CHECK ADMIN STATUS
    // ----------------------------------
    if (shop.status !== "active") {
        return {
            available: false,
            reason: "SHOP_NOT_ACTIVE"
        };
    }

    // ----------------------------------
    // 4. CHECK ACCEPTING ORDERS
    // ----------------------------------
    if (!Boolean(shop.accepting_orders)) {
        return {
            available: false,
            reason: "ORDERS_PAUSED"
        };
    }

    // ----------------------------------
    // 5. CHECK DELIVERY DATE
    // ----------------------------------
    const timezone = shop.timezone || "Asia/Kolkata";

    let current;

    try {
        current = getShopLocalDateTime(timezone);
    } catch {
        return {
            available: false,
            reason: "INVALID_SHOP_TIMEZONE"
        };
    }

    if (deliveryDate < current.date) {
        return {
            available: false,
            reason: "DELIVERY_DATE_IN_PAST"
        };
    }

    // ----------------------------------
    // 6. GET DELIVERY SLOT
    // ----------------------------------
    const [slots] = await pool.execute(
        `SELECT
            id,
            slot_date,
            start_time,
            end_time,
            max_orders,
            booked_orders,
            status
         FROM delivery_slots
         WHERE id = ?
           AND shop_id = ?
           AND slot_date = ?
         LIMIT 1`,
        [slotId, shopId, deliveryDate]
    );

    if (slots.length === 0) {
        return {
            available: false,
            reason: "DELIVERY_SLOT_NOT_FOUND"
        };
    }

    const slot = slots[0];

    // ----------------------------------
    // 7. CHECK SLOT STATUS
    // ----------------------------------
    if (slot.status !== "active") {
        return {
            available: false,
            reason: "DELIVERY_SLOT_INACTIVE"
        };
    }

    const startTime = normalizeTime(slot.start_time);
    const endTime = normalizeTime(slot.end_time);

    if (
        !startTime ||
        !endTime ||
        endTime <= startTime
    ) {
        return {
            available: false,
            reason: "INVALID_DELIVERY_SLOT_TIME"
        };
    }

    // ----------------------------------
    // 8. CHECK SAME-DAY PAST SLOT
    // ----------------------------------
    if (deliveryDate === current.date) {
        const currentDateTime =
            `${current.date} ${current.time}`;

        const selectedSlotDateTime =
            `${deliveryDate} ${startTime}`;

        if (selectedSlotDateTime <= currentDateTime) {
            return {
                available: false,
                reason: "DELIVERY_SLOT_IN_PAST"
            };
        }
    }

    // ----------------------------------
    // 9. CHECK TEMPORARY CLOSURE
    // ----------------------------------
    if (shop.temporary_closed_until_local) {
        const temporaryCloseDateTime =
            shop.temporary_closed_until_local;

        const selectedSlotDateTime =
            `${deliveryDate} ${startTime}`;

        if (
            selectedSlotDateTime <= temporaryCloseDateTime
        ) {
            return {
                available: false,
                reason: "SHOP_TEMPORARILY_CLOSED"
            };
        }
    }

    // ----------------------------------
    // 10. CHECK HOLIDAY
    // ----------------------------------
    const [holidays] = await pool.execute(
        `SELECT
            id,
            start_date,
            end_date,
            reason
         FROM shop_holidays
         WHERE shop_id = ?
           AND is_active = 1
           AND start_date <= ?
           AND end_date >= ?
         LIMIT 1`,
        [shopId, deliveryDate, deliveryDate]
    );

    if (holidays.length > 0) {
        return {
            available: false,
            reason: "SHOP_HOLIDAY",
            holiday: holidays[0]
        };
    }

    // ----------------------------------
    // 11. CHECK AVAILABILITY MODE
    // ----------------------------------
    if (shop.availability_mode === "force_closed") {
        return {
            available: false,
            reason: "SHOP_FORCE_CLOSED"
        };
    }

    // ----------------------------------
    // 12. CHECK BUSINESS HOURS
    // ----------------------------------
    if (shop.availability_mode !== "force_open") {
        const weekday = getWeekday(deliveryDate);

        const [businessHours] = await pool.execute(
            `SELECT
                opening_time,
                closing_time,
                is_closed
             FROM shop_business_hours
             WHERE shop_id = ?
               AND day_of_week = ?
             LIMIT 1`,
            [shopId, weekday]
        );

        if (businessHours.length === 0) {
            return {
                available: false,
                reason: "SHOP_CLOSED_ON_SELECTED_DATE"
            };
        }

        if (
            !isSlotWithinBusinessHours(
                slot,
                businessHours[0]
            )
        ) {
            return {
                available: false,
                reason: "SLOT_OUTSIDE_BUSINESS_HOURS"
            };
        }
    }

    // ----------------------------------
    // 13. CHECK SLOT CAPACITY
    // ----------------------------------
    const maxOrders = Number(slot.max_orders);
    const bookedOrders = Number(slot.booked_orders);

    if (
        !Number.isInteger(maxOrders) ||
        !Number.isInteger(bookedOrders) ||
        maxOrders <= 0 ||
        bookedOrders < 0
    ) {
        return {
            available: false,
            reason: "INVALID_SLOT_CAPACITY"
        };
    }

    const remainingOrders = maxOrders - bookedOrders;

    if (remainingOrders <= 0) {
        return {
            available: false,
            reason: "DELIVERY_SLOT_FULL"
        };
    }

    // ----------------------------------
    // 14. SUCCESS RESPONSE
    // ----------------------------------
    return {
        available: true,
        shop_id: shop.id,
        shop_name: shop.shop_name,
        delivery_date: deliveryDate,
        slot_id: slot.id,
        start_time: slot.start_time,
        end_time: slot.end_time,
        max_orders: maxOrders,
        booked_orders: bookedOrders,
        remaining_orders: remainingOrders,
        timezone,
        message: "Scheduled delivery slot is available."
    };
};
