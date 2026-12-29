
import pool from "../config/database.js";

// ======================================
// GET CURRENT DATE AND TIME IN SHOP TIMEZONE
// ======================================
const getShopLocalDateTime = (
    timezone = "Asia/Kolkata",
    now = new Date()
) => {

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
    if (!businessHours) {
        return null;
    }

    if (Boolean(businessHours.is_closed)) {
        return false;
    }

    const openingTime = normalizeTime(
        businessHours.opening_time
    );

    const closingTime = normalizeTime(
        businessHours.closing_time
    );

    if (!openingTime || !closingTime) {
        return null;
    }

    return (
        currentTime >= openingTime &&
        currentTime < closingTime
    );
};

const calculateShopIsOpen = (
    shop,
    current,
    {
        temporarilyClosed = false,
        hasHoliday = false,
        businessHours = null
    } = {}
) => {
    if (
        (shop.status !== undefined && shop.status !== "active") ||
        temporarilyClosed ||
        hasHoliday
    ) {
        return false;
    }

    if (shop.availability_mode === "force_open") {
        return true;
    }
    if (shop.availability_mode === "force_closed") {
        return false;
    }

    if (!businessHours) {
        return null;
    }

    return isWithinBusinessHours(businessHours, current.time);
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
    let businessHours = null;
    if (!["force_open", "force_closed"].includes(shop.availability_mode)) {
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
        businessHours = hours[0] || null;
    }

    const isOpen = calculateShopIsOpen(
        shop,
        current,
        { businessHours }
    );

    // ----------------------------------
    // 6. CHECK ACCEPTING ORDERS
    // ----------------------------------
    const acceptingOrders =
        shop.accepting_orders === true ||
        Number(shop.accepting_orders) === 1;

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
            isOpen === true && acceptingOrders,

        availability_mode: shop.availability_mode,

        preparation_time: shop.preparation_time,

        current_date: current.date,
        current_time: current.time,
        timezone,

        next_step: isOpen === null
            ? "OPENING_HOURS_UNAVAILABLE"
            : isOpen
            ? acceptingOrders
                ? "INSTANT_ORDER_AVAILABLE"
                : "ORDERS_PAUSED"
            : "CHECK_SCHEDULED_DELIVERY",

        reason: isOpen === null
            ? "OPENING_HOURS_UNAVAILABLE"
            : !isOpen
            ? "SHOP_CLOSED"
            : !acceptingOrders
                ? "ORDERS_PAUSED"
                : "SHOP_OPEN"
    };
};

export const getBulkShopAvailability = async (
    shops,
    {
        executor = pool,
        lockRows = false,
        now = new Date()
    } = {}
) => {
    if (!Array.isArray(shops)) {
        throw new TypeError("Shops must be provided as an array.");
    }

    if (shops.length === 0) {
        return new Map();
    }

    const shopStates = new Map();
    const holidayCandidates = [];

    for (const shop of shops) {
        const shopId = Number(shop.shop_id ?? shop.id);
        const timezone = shop.timezone || "Asia/Kolkata";
        const current = getShopLocalDateTime(timezone, now);
        const temporaryCloseTime = shop.temporary_closed_until
            ? new Date(shop.temporary_closed_until)
            : null;
        const temporarilyClosed = Boolean(
            temporaryCloseTime &&
            !Number.isNaN(temporaryCloseTime.getTime()) &&
            temporaryCloseTime > now
        );

        shopStates.set(shopId, {
            shop,
            timezone,
            current,
            temporarilyClosed,
            hasHoliday: false,
            businessHours: null
        });

        if (
            (shop.status === undefined || shop.status === "active") &&
            !temporarilyClosed
        ) {
            holidayCandidates.push({
                shopId,
                current
            });
        }
    }

    if (holidayCandidates.length > 0) {
        const holidayConditions = holidayCandidates
            .map(() =>
                "(shop_id = ? AND start_date <= ? AND end_date >= ?)"
            )
            .join(" OR ");
        const holidayValues = holidayCandidates.flatMap(
            ({ shopId, current }) => [
                shopId,
                current.date,
                current.date
            ]
        );
        const [holidays] = await executor.execute(
            `SELECT shop_id
             FROM shop_holidays
             WHERE is_active = 1
               AND (${holidayConditions})${
                lockRows ? " FOR UPDATE" : ""
             }`,
            holidayValues
        );

        for (const holiday of holidays) {
            const state = shopStates.get(Number(holiday.shop_id));
            if (state) {
                state.hasHoliday = true;
            }
        }
    }

    const hoursCandidates = [...shopStates.entries()]
        .filter(([, state]) =>
            !state.temporarilyClosed &&
            !state.hasHoliday &&
            (state.shop.status === undefined ||
                state.shop.status === "active") &&
            !["force_open", "force_closed"].includes(
                state.shop.availability_mode
            )
        );

    if (hoursCandidates.length > 0) {
        const shopIds = hoursCandidates.map(([shopId]) => shopId);
        const weekdays = [
            ...new Set(
                hoursCandidates.map(([, state]) => state.current.weekday)
            )
        ];
        const shopPlaceholders = shopIds.map(() => "?").join(", ");
        const weekdayPlaceholders = weekdays.map(() => "?").join(", ");
        const [hours] = await executor.execute(
            `SELECT shop_id, day_of_week, opening_time, closing_time, is_closed
             FROM shop_business_hours
             WHERE shop_id IN (${shopPlaceholders})
               AND day_of_week IN (${weekdayPlaceholders})
             ORDER BY shop_id, day_of_week${
                lockRows ? " FOR UPDATE" : ""
             }`,
            [...shopIds, ...weekdays]
        );

        for (const hour of hours) {
            const state = shopStates.get(Number(hour.shop_id));
            if (state && hour.day_of_week === state.current.weekday) {
                state.businessHours = hour;
            }
        }
    }

    const availabilityByShopId = new Map();

    for (const [shopId, state] of shopStates) {
        const { shop, current } = state;
        const isOpen = calculateShopIsOpen(
            shop,
            current,
            state
        );
        let reason = isOpen === null
            ? "OPENING_HOURS_UNAVAILABLE"
            : "SHOP_CLOSED";

        if (shop.status !== undefined && shop.status !== "active") {
            reason = `SHOP_${String(shop.status).toUpperCase()}`;
        } else if (state.temporarilyClosed) {
            reason = "TEMPORARILY_CLOSED";
        } else if (state.hasHoliday) {
            reason = "SHOP_HOLIDAY";
        }

        const acceptingOrders =
            shop.accepting_orders === true ||
            Number(shop.accepting_orders) === 1;
        availabilityByShopId.set(shopId, {
            is_open: isOpen,
            accepting_orders: acceptingOrders,
            can_order_instantly:
                isOpen === true && acceptingOrders,
            availability_mode: shop.availability_mode,
            preparation_time: shop.preparation_time,
            timezone: state.timezone,
            current_date: current.date,
            current_time: current.time,
            reason: isOpen === true
                ? acceptingOrders
                    ? "SHOP_OPEN"
                    : "ORDERS_PAUSED"
                : reason
        });
    }

    return availabilityByShopId;
};
