
import pool from "../config/database.js";

// ======================================
// GET CURRENT DATE AND TIME IN SHOP TIMEZONE
// ======================================
const getShopLocalDateTime = (timezone = "Asia/Kolkata") => {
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

    const date = `${getValue(dateParts, "year")}-${getValue(dateParts, "month")}-${getValue(dateParts, "day")}`;

    const time = `${getValue(timeParts, "hour")}:${getValue(timeParts, "minute")}:${getValue(timeParts, "second")}`;

    const weekday = new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        weekday: "long"
    }).format(now).toLowerCase();

    return {
        date,
        time,
        weekday,
        timestamp: now
    };
};

// ======================================
// NORMALIZE TIME
// ======================================
const normalizeTime = (time) => {
    if (!time) return null;

    const parts = String(time).split(":");

    const hours = parts[0].padStart(2, "0");
    const minutes = parts[1].padStart(2, "0");
    const seconds = (parts[2] || "00").padStart(2, "0");

    return `${hours}:${minutes}:${seconds}`;
};

// ======================================
// CHECK CURRENT TIME WITHIN BUSINESS HOURS
// ======================================
const isWithinBusinessHours = (
    businessHours,
    currentTime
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

    if (!openingTime || !closingTime) {
        return false;
    }

    return (
        currentTime >= openingTime &&
        currentTime < closingTime
    );
};

// ======================================
// GET SHOP AVAILABILITY
// ======================================
export const getShopAvailability = async (shopId) => {
    const id = Number(shopId);

    if (!Number.isInteger(id) || id <= 0) {
        return {
            exists: false,
            is_open: false,
            accepting_orders: false,
            can_order_instantly: false,
            reason: "INVALID_SHOP_ID"
        };
    }

    // ----------------------------------
    // 1. GET SHOP
    // ----------------------------------
    const [shops] = await pool.execute(
        `SELECT
            id,
            shop_name,
            status,
            availability_mode,
            accepting_orders,
            temporary_closed_until,
            temporary_close_reason,
            preparation_time,
            timezone
         FROM shops
         WHERE id = ?
         LIMIT 1`,
        [id]
    );

    if (shops.length === 0) {
        return {
            exists: false,
            is_open: false,
            accepting_orders: false,
            can_order_instantly: false,
            reason: "SHOP_NOT_FOUND"
        };
    }

    const shop = shops[0];

    const timezone = shop.timezone || "Asia/Kolkata";

    const current = getShopLocalDateTime(timezone);

    // ----------------------------------
    // 2. CHECK ADMIN SHOP STATUS
    // ----------------------------------
    if (shop.status !== "active") {
        return {
            exists: true,
            shop_id: shop.id,
            shop_name: shop.shop_name,
            is_open: false,
            accepting_orders: false,
            can_order_instantly: false,
            reason: `SHOP_${String(shop.status).toUpperCase()}`
        };
    }

    // ----------------------------------
    // 3. CHECK TEMPORARY CLOSURE
    // ----------------------------------
    if (shop.temporary_closed_until) {
        const temporaryCloseTime = new Date(
            shop.temporary_closed_until
        );

        if (
            !Number.isNaN(temporaryCloseTime.getTime()) &&
            temporaryCloseTime > current.timestamp
        ) {
            return {
                exists: true,
                shop_id: shop.id,
                shop_name: shop.shop_name,
                is_open: false,
                accepting_orders: false,
                can_order_instantly: false,
                temporary_closed_until:
                    shop.temporary_closed_until,
                temporary_close_reason:
                    shop.temporary_close_reason,
                current_date: current.date,
                current_time: current.time,
                timezone,
                next_step: "CHECK_SCHEDULED_DELIVERY",
                reason: "TEMPORARILY_CLOSED"
            };
        }
    }

    // ----------------------------------
    // 4. CHECK PLANNED HOLIDAYS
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
        [id, current.date, current.date]
    );

    if (holidays.length > 0) {
        return {
            exists: true,
            shop_id: shop.id,
            shop_name: shop.shop_name,
            is_open: false,
            accepting_orders: false,
            can_order_instantly: false,
            holiday: holidays[0],
            current_date: current.date,
            current_time: current.time,
            timezone,
            next_step: "CHECK_SCHEDULED_DELIVERY",
            reason: "SHOP_HOLIDAY"
        };
    }

    // ----------------------------------
    // 5. CHECK AVAILABILITY MODE
    // ----------------------------------
    let isOpen = false;

    if (shop.availability_mode === "force_open") {
        isOpen = true;
    } else if (shop.availability_mode === "force_closed") {
        isOpen = false;
    } else {
        // Automatic weekly business hours
        const [hours] = await pool.execute(
            `SELECT
                opening_time,
                closing_time,
                is_closed
             FROM shop_business_hours
             WHERE shop_id = ?
               AND day_of_week = ?
             LIMIT 1`,
            [id, current.weekday]
        );

        if (hours.length > 0) {
            isOpen = isWithinBusinessHours(
                hours[0],
                current.time
            );
        }
    }

    // ----------------------------------
    // 6. CHECK ACCEPTING ORDERS
    // ----------------------------------
    const acceptingOrders = Boolean(
        shop.accepting_orders
    );

    // ----------------------------------
    // 7. FINAL AVAILABILITY RESPONSE
    // ----------------------------------
    return {
        exists: true,
        shop_id: shop.id,
        shop_name: shop.shop_name,

        is_open: isOpen,
        accepting_orders: acceptingOrders,

        can_order_instantly:
            isOpen && acceptingOrders,

        availability_mode: shop.availability_mode,

        preparation_time: shop.preparation_time,

        current_date: current.date,
        current_time: current.time,
        timezone,

        next_step: isOpen
            ? acceptingOrders
                ? "INSTANT_ORDER_AVAILABLE"
                : "ORDERS_PAUSED"
            : "CHECK_SCHEDULED_DELIVERY",

        reason: !isOpen
            ? "SHOP_CLOSED"
            : !acceptingOrders
                ? "ORDERS_PAUSED"
                : "SHOP_OPEN"
    };
};
