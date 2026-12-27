
import pool from "../config/database.js";

// ======================================
// GET CUSTOMER DELIVERY TRACKING
// ======================================
export const getCustomerDeliveryTracking = async (
    customerId,
    shopOrderId
) => {
    const [rows] = await pool.execute(
        `SELECT
            so.id AS shop_order_id,
            so.shop_order_number,
            so.order_status,
            so.delivery_status,

            so.delivery_boy_id,

            u.full_name AS delivery_boy_name,
            u.phone AS delivery_boy_phone,

            dp.vehicle_type,
            dp.vehicle_number,

            o.delivery_address_line,
            o.delivery_landmark,
            o.delivery_city,
            o.delivery_state,
            o.delivery_postal_code,
            o.delivery_latitude,
            o.delivery_longitude,

            s.shop_name AS shop_name,
            s.address_line AS shop_address,
            s.city AS shop_city,

            s.latitude AS shop_latitude,
            s.longitude AS shop_longitude,

            CASE
                WHEN so.delivery_status IN ('assigned', 'accepted', 'picked_up', 'in_transit')
                 AND dp.current_latitude BETWEEN -90 AND 90
                 AND dp.current_longitude BETWEEN -180 AND 180
                    THEN dp.current_latitude
                ELSE NULL
            END AS current_latitude,
            CASE
                WHEN so.delivery_status IN ('assigned', 'accepted', 'picked_up', 'in_transit')
                 AND dp.current_latitude BETWEEN -90 AND 90
                 AND dp.current_longitude BETWEEN -180 AND 180
                    THEN dp.current_longitude
                ELSE NULL
            END AS current_longitude,
            CASE
                WHEN so.delivery_status IN ('assigned', 'accepted', 'picked_up', 'in_transit')
                    THEN dp.location_updated_at
                ELSE NULL
            END AS location_updated_at,

            CASE
                WHEN so.delivery_status NOT IN ('assigned', 'accepted', 'picked_up', 'in_transit')
                    THEN 'not_available'
                WHEN dp.location_updated_at IS NULL
                  OR dp.current_latitude NOT BETWEEN -90 AND 90
                  OR dp.current_longitude NOT BETWEEN -180 AND 180
                  OR dp.location_updated_at >
                    DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 30 SECOND)
                    THEN 'not_available'
                WHEN dp.is_available = 1
                 AND dp.location_updated_at >=
                    DATE_SUB(
                        CURRENT_TIMESTAMP,
                        INTERVAL 2 MINUTE
                    )
                 AND dp.location_updated_at <=
                    DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 30 SECOND)
                    THEN 'live'
                ELSE 'stale'
            END AS location_status

        FROM shop_orders so

        INNER JOIN orders o
            ON so.order_id = o.id

        INNER JOIN shops s
            ON so.shop_id = s.id

        LEFT JOIN users u
            ON so.delivery_boy_id = u.id

        LEFT JOIN delivery_boy_profiles dp
            ON so.delivery_boy_id = dp.delivery_boy_id

        WHERE so.id = ?
        AND o.customer_id = ?

        LIMIT 1`,
        [shopOrderId, customerId]
    );

    return rows[0] || null;
};

// ======================================
// GET CUSTOMER DELIVERY LOCATION HISTORY
// INCLUDING REASSIGNED DELIVERY BOYS
// ======================================
export const getCustomerDeliveryLocationHistory = async (
    customerId,
    shopOrderId,
    limit = 100
) => {
    // ======================================
    // VERIFY CUSTOMER ORDER OWNERSHIP
    // ======================================
    const [orders] = await pool.execute(
        `SELECT
            so.id AS shop_order_id,
            so.shop_order_number

         FROM shop_orders so

         INNER JOIN orders o
            ON so.order_id = o.id

         WHERE so.id = ?
         AND o.customer_id = ?

         LIMIT 1`,
        [shopOrderId, customerId]
    );

    if (orders.length === 0) {
        return null;
    }

    const order = orders[0];

    // ======================================
    // GET ALL DELIVERY BOYS ASSIGNED TO ORDER
    // ======================================
    const [assignments] = await pool.execute(
        `SELECT
            dah.delivery_boy_id,
            u.full_name AS delivery_boy_name,
            dah.assignment_status,
            dah.failure_reason,
            dah.assigned_at,
            dah.completed_at

         FROM delivery_assignment_history dah

         LEFT JOIN users u
            ON dah.delivery_boy_id = u.id

         WHERE dah.shop_order_id = ?

         ORDER BY dah.assigned_at ASC, dah.id ASC`,
        [order.shop_order_id]
    );

    // ======================================
    // GET GPS HISTORY FROM ALL ASSIGNMENTS
    // ======================================
    const safeLimit = Math.min(
        Math.max(Number.parseInt(limit, 10) || 100, 1),
        500
    );

    const [locations] = await pool.execute(
        `SELECT
            l.delivery_boy_id,
            u.full_name AS delivery_boy_name,

            l.latitude,
            l.longitude,
            l.recorded_at

         FROM delivery_boy_location_history l

         INNER JOIN delivery_assignment_history dah
            ON dah.shop_order_id = l.shop_order_id
            AND dah.delivery_boy_id = l.delivery_boy_id

         INNER JOIN shop_orders so
            ON so.id = l.shop_order_id

         LEFT JOIN users u
            ON l.delivery_boy_id = u.id

         WHERE l.shop_order_id = ?
         AND so.delivery_status IN ('picked_up', 'in_transit', 'delivered')
         AND dah.assignment_status IN ('picked_up', 'in_transit', 'delivered')
         ORDER BY l.recorded_at ASC, l.id ASC

         LIMIT ?`,
        [
            order.shop_order_id,
            safeLimit
        ]
    );

    // ======================================
    // RETURN COMPLETE DELIVERY HISTORY
    // ======================================
    return {
        shop_order_id: order.shop_order_id,
        shop_order_number: order.shop_order_number,

        total_assignments: assignments.length,
        assignments,

        total_locations: locations.length,
        locations
    };
};
