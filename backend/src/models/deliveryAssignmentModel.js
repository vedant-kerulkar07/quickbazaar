
import pool from "../config/database.js";

// ======================================
// GET ORDERS READY FOR ASSIGNMENT
// INCLUDING FAILED DELIVERIES
// ======================================
export const getOrdersReadyForAssignment = async () => {
    const [rows] = await pool.execute(
        `SELECT
            so.id AS shop_order_id,
            so.shop_order_number,
            so.shop_id,
            so.total_amount,
            so.order_status,
            so.delivery_status,
            so.created_at,
            s.shop_name,
            s.latitude AS shop_latitude,
            s.longitude AS shop_longitude,
            o.delivery_full_name,
            o.delivery_phone,
            o.delivery_city,
            o.delivery_state,
            o.delivery_postal_code

         FROM shop_orders so

         INNER JOIN shops s
            ON so.shop_id = s.id

         INNER JOIN orders o
            ON so.order_id = o.id

         WHERE so.order_status = 'ready_for_pickup'
         AND so.delivery_status IN ('pending', 'failed')
         AND so.delivery_boy_id IS NULL

         ORDER BY so.created_at ASC`
    );

    return rows;
};

// ======================================
// AUTOMATIC DELIVERY BOY ASSIGNMENT
// NEAREST AVAILABLE DELIVERY BOY
// SAFE CONCURRENT ASSIGNMENT
// ======================================
export const autoAssignDeliveryBoyToOrder = async (
    shopOrderId
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // A partner with GPS stale beyond two minutes cannot receive assignments.
        await connection.execute(
            `UPDATE delivery_boy_profiles dp
             INNER JOIN users u ON u.id = dp.delivery_boy_id
             SET dp.is_available = 0
             WHERE dp.is_available = 1
             AND u.status = 'active'
             AND u.email_verified = 1
             AND (
                dp.location_updated_at IS NULL
                OR dp.location_updated_at <
                    DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 2 MINUTE)
                OR dp.location_updated_at >
                    DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 30 SECOND)
                OR dp.current_latitude IS NULL
                OR dp.current_latitude NOT BETWEEN -90 AND 90
                OR dp.current_longitude IS NULL
                OR dp.current_longitude NOT BETWEEN -180 AND 180
             )`
        );

        // Read order details before locking. Candidate selection must happen
        // first so both assignment and Go Offline can lock profile, then order.
        const [orderRows] = await connection.execute(
            `SELECT
                so.id,
                so.shop_id,
                so.order_status,
                so.delivery_status,
                so.delivery_boy_id,
                s.latitude AS shop_latitude,
                s.longitude AS shop_longitude

             FROM shop_orders so

             INNER JOIN shops s
                ON so.shop_id = s.id

             WHERE so.id = ?`,
            [shopOrderId]
        );

        if (orderRows.length === 0) {
            throw new Error("ORDER_NOT_FOUND");
        }

        const order = orderRows[0];

        if (
            order.order_status !== "ready_for_pickup" ||
            !["pending", "failed"].includes(order.delivery_status) ||
            order.delivery_boy_id !== null
        ) {
            await connection.rollback();
            return null;
        }

        // ======================================
        // CHECK SHOP LOCATION
        // ======================================
        if (
            order.shop_latitude === null ||
            order.shop_longitude === null ||
            !Number.isFinite(Number(order.shop_latitude)) ||
            !Number.isFinite(Number(order.shop_longitude)) ||
            Number(order.shop_latitude) < -90 ||
            Number(order.shop_latitude) > 90 ||
            Number(order.shop_longitude) < -180 ||
            Number(order.shop_longitude) > 180
        ) {
            throw new Error("SHOP_LOCATION_MISSING");
        }

        // ======================================
        // FIND AVAILABLE DELIVERY BOYS
        // ORDER BY NEAREST DISTANCE
        // ======================================
        const [boyRows] = await connection.execute(
            `SELECT
                u.id AS delivery_boy_id,
                u.full_name,

                (
                    6371 * ACOS(
                        LEAST(1, GREATEST(-1,
                            COS(RADIANS(?)) *
                            COS(RADIANS(dp.current_latitude)) *
                            COS(
                                RADIANS(dp.current_longitude) -
                                RADIANS(?)
                            ) +
                            SIN(RADIANS(?)) *
                            SIN(RADIANS(dp.current_latitude))
                        ))
                    )
                ) AS distance_km

             FROM users u

             INNER JOIN delivery_boy_profiles dp
                ON u.id = dp.delivery_boy_id

             WHERE u.role = 'delivery_boy'
             AND u.status = 'active'
             AND u.email_verified = 1
             AND dp.is_available = 1
             AND dp.current_latitude IS NOT NULL
             AND dp.current_longitude IS NOT NULL
             AND dp.current_latitude BETWEEN -90 AND 90
             AND dp.current_longitude BETWEEN -180 AND 180
             AND dp.location_updated_at >=
                DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 2 MINUTE)
             AND dp.location_updated_at <=
                DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 30 SECOND)

             AND NOT EXISTS (
                SELECT 1
                FROM shop_orders active_order
                WHERE active_order.delivery_boy_id = u.id
                AND active_order.delivery_status IN (
                    'assigned',
                    'accepted',
                    'picked_up',
                    'in_transit'
                )
             )

             AND NOT EXISTS (
                SELECT 1
                FROM delivery_assignment_history history
                WHERE history.shop_order_id = ?
                AND history.delivery_boy_id = u.id
                AND history.assignment_status IN ('failed', 'rejected')
             )

             ORDER BY distance_km ASC, u.id ASC`,
            [
                order.shop_latitude,
                order.shop_longitude,
                order.shop_latitude,
                shopOrderId
            ]
        );

        // ======================================
        // TRY CANDIDATES ONE BY ONE
        // LOCK PROFILE BEFORE CLAIMING
        // ======================================
        let assignedDeliveryBoy = null;

        for (const candidate of boyRows) {

            // LOCK DELIVERY BOY PROFILE
            const [profileRows] = await connection.execute(
                `SELECT
                    delivery_boy_id,
                    is_available
                 FROM delivery_boy_profiles
                 WHERE delivery_boy_id = ?
                 AND is_available = 1
                 FOR UPDATE`,
                [candidate.delivery_boy_id]
            );

            // ANOTHER TRANSACTION MAY HAVE CLAIMED THIS BOY
            if (profileRows.length === 0) {
                continue;
            }

            const [lockedOrderRows] = await connection.execute(
                `SELECT id, order_status, delivery_status, delivery_boy_id
                 FROM shop_orders
                 WHERE id = ?
                 FOR UPDATE`,
                [shopOrderId]
            );
            if (lockedOrderRows.length === 0) {
                throw new Error("ORDER_NOT_FOUND");
            }
            const lockedOrder = lockedOrderRows[0];
            if (
                lockedOrder.order_status !== "ready_for_pickup" ||
                !["pending", "failed"].includes(lockedOrder.delivery_status) ||
                lockedOrder.delivery_boy_id !== null
            ) {
                await connection.rollback();
                return null;
            }

            // ======================================
            // RECHECK DELIVERY BOY STATUS
            // ======================================
            const [userRows] = await connection.execute(
                `SELECT id
                 FROM users
                 WHERE id = ?
                 AND role = 'delivery_boy'
                 AND status = 'active'
                 LIMIT 1`,
                [candidate.delivery_boy_id]
            );

            if (userRows.length === 0) {
                continue;
            }

            // ======================================
            // RECHECK ACTIVE DELIVERIES
            // LOCKING READ
            // ======================================
            const [activeOrders] = await connection.execute(
                `SELECT id
                 FROM shop_orders
                 WHERE delivery_boy_id = ?
                 AND delivery_status IN (
                    'assigned',
                    'accepted',
                    'picked_up',
                    'in_transit'
                 )
                 LIMIT 1
                 FOR UPDATE`,
                [candidate.delivery_boy_id]
            );

            if (activeOrders.length > 0) {
                continue;
            }

            // ======================================
            // CLAIM DELIVERY BOY
            // CONDITIONAL UPDATE
            // ======================================
            const [availabilityResult] = await connection.execute(
                `UPDATE delivery_boy_profiles
                 SET is_available = 0
                 WHERE delivery_boy_id = ?
                 AND is_available = 1`,
                [candidate.delivery_boy_id]
            );

            if (availabilityResult.affectedRows !== 1) {
                continue;
            }

            // ======================================
            // ASSIGN ORDER
            // ======================================
            const [assignmentResult] = await connection.execute(
                `UPDATE shop_orders
                 SET
                    delivery_boy_id = ?,
                    delivery_status = 'assigned'
                 WHERE id = ?
                 AND delivery_boy_id IS NULL
                 AND delivery_status IN ('pending', 'failed')
                 AND order_status = 'ready_for_pickup'`,
                [
                    candidate.delivery_boy_id,
                    shopOrderId
                ]
            );

            if (assignmentResult.affectedRows !== 1) {
                throw new Error("ORDER_ASSIGNMENT_FAILED");
            }

            // ======================================
            // SAVE ASSIGNMENT HISTORY
            // ======================================
            await connection.execute(
                `INSERT INTO delivery_assignment_history (
                    shop_order_id,
                    delivery_boy_id,
                    assignment_status
                )
                VALUES (?, ?, 'assigned')`,
                [
                    shopOrderId,
                    candidate.delivery_boy_id
                ]
            );

            assignedDeliveryBoy = {
                delivery_boy_id: candidate.delivery_boy_id,
                full_name: candidate.full_name,
                distance_km: Number(
                    Number(candidate.distance_km).toFixed(2)
                )
            };

            break;
        }

        // ======================================
        // NO DELIVERY BOY AVAILABLE
        // ======================================
        if (!assignedDeliveryBoy) {
            await connection.rollback();
            return null;
        }

        await connection.commit();

        return assignedDeliveryBoy;

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};
