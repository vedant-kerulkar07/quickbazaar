
import pool from "../config/database.js";

import {
    getShopAvailability
} from "../services/shopAvailabilityService.js";

import {
    checkScheduledDeliveryAvailability
} from "../services/scheduledDeliveryService.js";

// ======================================
// VALIDATE DATE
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
// GET CURRENT DATE AND TIME IN TIMEZONE
// ======================================
const getLocalDateTime = (timezone = "Asia/Kolkata") => {
    const now = new Date();

    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
    }).formatToParts(now);

    const get = (type) =>
        parts.find(part => part.type === type)?.value;

    return {
        date: `${get("year")}-${get("month")}-${get("day")}`,
        time: `${get("hour")}:${get("minute")}:${get("second")}`
    };
};

// ======================================
// GET CUSTOMER SHOP AVAILABILITY
// ======================================
export const getCustomerShopAvailability = async (req, res) => {
    try {
        const shopId = Number(req.params.shopId);

        if (!Number.isInteger(shopId) || shopId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid shop ID."
            });
        }

        const availability = await getShopAvailability(shopId);

        if (!availability.exists) {
            return res.status(404).json({
                success: false,
                message: "Shop not found."
            });
        }

        return res.status(200).json({
            success: true,
            data: availability
        });

    } catch (error) {
        console.error("Customer shop availability error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch shop availability."
        });
    }
};

// ======================================
// GET AVAILABLE DELIVERY SLOTS
// ======================================
export const getCustomerDeliverySlots = async (req, res) => {
    try {
        const shopId = Number(req.params.shopId);
        const requestedDate = req.query.date;

        if (!Number.isInteger(shopId) || shopId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid shop ID."
            });
        }

        if (requestedDate && !isValidDate(requestedDate)) {
            return res.status(400).json({
                success: false,
                message: "Invalid date. Use YYYY-MM-DD format."
            });
        }

        // Get shop timezone
        const [shops] = await pool.execute(
            `SELECT id, timezone
             FROM shops
             WHERE id = ?
               AND status = 'active'
             LIMIT 1`,
            [shopId]
        );

        if (shops.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Shop not found or unavailable."
            });
        }

        const timezone = shops[0].timezone || "Asia/Kolkata";
        const current = getLocalDateTime(timezone);

        const deliveryDate = requestedDate || current.date;

        if (deliveryDate < current.date) {
            return res.status(400).json({
                success: false,
                message: "Delivery date cannot be in the past."
            });
        }

        // Get active slots for the selected date
        const [slots] = await pool.execute(
            `SELECT
                id AS slot_id,
                slot_date,
                start_time,
                end_time,
                max_orders,
                booked_orders
             FROM delivery_slots
             WHERE shop_id = ?
               AND slot_date = ?
               AND status = 'active'
             ORDER BY start_time ASC`,
            [shopId, deliveryDate]
        );

        const availableSlots = [];

        for (const slot of slots) {
            // Do not show slots that have already ended today
            if (
                deliveryDate === current.date &&
                String(slot.end_time) <= current.time
            ) {
                continue;
            }

            const result =
                await checkScheduledDeliveryAvailability(
                    shopId,
                    slot.slot_id,
                    deliveryDate
                );

            if (result.available) {
                availableSlots.push({
                    slot_id: slot.slot_id,
                    slot_date: deliveryDate,
                    start_time: slot.start_time,
                    end_time: slot.end_time,
                    max_orders: Number(slot.max_orders),
                    booked_orders: Number(slot.booked_orders),
                    remaining_orders: result.remaining_orders
                });
            }
        }

        return res.status(200).json({
            success: true,
            shop_id: shopId,
            delivery_date: deliveryDate,
            total_available_slots: availableSlots.length,
            data: availableSlots
        });

    } catch (error) {
        console.error("Customer delivery slots error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch available delivery slots."
        });
    }
};
