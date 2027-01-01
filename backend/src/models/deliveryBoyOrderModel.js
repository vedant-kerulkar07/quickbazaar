
import pool from "../config/database.js";
import { insertBackgroundJobOutboxEvent } from "./backgroundJobOutboxModel.js";
import { BASE_DELIVERY_EARNING } from "../config/deliveryEarnings.js";

// ======================================
// UPDATE DELIVERY ASSIGNMENT HISTORY
// ======================================
const updateAssignmentHistory = async (
    connection,
    {
        shopOrderId,
        deliveryBoyId,
        previousStatus,
        newStatus,
        failureReason = null,
        completed = false
    }
) => {
    const [result] = await connection.execute(
        `UPDATE delivery_assignment_history
         SET
            assignment_status = ?,
            failure_reason = ?,
            completed_at = ?
         WHERE shop_order_id = ?
         AND delivery_boy_id = ?
         AND assignment_status = ?
         ORDER BY id DESC
         LIMIT 1`,
        [
            newStatus,
            failureReason,
            completed ? new Date() : null,
            shopOrderId,
            deliveryBoyId,
            previousStatus
        ]
    );

    // SUPPORT ORDERS ASSIGNED BEFORE HISTORY WAS IMPLEMENTED
    if (result.affectedRows === 0) {
        await connection.execute(
            `INSERT INTO delivery_assignment_history (
                shop_order_id,
                delivery_boy_id,
                assignment_status,
                failure_reason,
                completed_at
            )
            VALUES (?, ?, ?, ?, ?)`,
            [
                shopOrderId,
                deliveryBoyId,
                newStatus,
                failureReason,
                completed ? new Date() : null
            ]
        );
    }
};

// ======================================
// GET ASSIGNED ORDERS FOR DELIVERY BOY
// ======================================
export const getDeliveryBoyAssignedOrders = async (
    deliveryBoyId
) => {
    const [rows] = await pool.execute(
        `SELECT
            so.id AS shop_order_id,
            so.shop_order_number,
            so.total_amount,
            so.order_status,
            so.delivery_status,
            so.created_at,

            s.id AS shop_id,
            s.shop_name,
            s.phone AS shop_phone,
            s.address_line AS shop_address,
            s.city AS shop_city,
            s.latitude AS shop_latitude,
            s.longitude AS shop_longitude,

            o.order_number,
            o.delivery_full_name,
            o.delivery_phone,
            o.delivery_city,
            o.delivery_state,
            o.delivery_postal_code,
            o.delivery_address_line,
            o.delivery_latitude,
            o.delivery_longitude

         FROM shop_orders so

         INNER JOIN shops s
            ON so.shop_id = s.id

         INNER JOIN orders o
            ON so.order_id = o.id

         WHERE so.delivery_boy_id = ?

         AND so.delivery_status IN (
            'assigned',
            'accepted',
            'picked_up',
            'in_transit'
         )

         ORDER BY so.created_at ASC`,
        [deliveryBoyId]
    );

    return rows;
};

// ======================================
// GET ASSIGNED ORDER DETAILS
// ======================================
export const getDeliveryBoyOrderDetails = async (
    deliveryBoyId,
    shopOrderId
) => {
    const [rows] = await pool.execute(
        `SELECT
            so.id AS shop_order_id,
            so.shop_order_number,
            so.total_amount,
            so.order_status,
            so.delivery_status,
            so.notes,
            so.created_at,

            s.id AS shop_id,
            s.shop_name,
            s.phone AS shop_phone,
            s.address_line AS shop_address,
            s.city AS shop_city,
            s.latitude AS shop_latitude,
            s.longitude AS shop_longitude,

            o.order_number,
            o.delivery_full_name,
            o.delivery_phone,
            o.delivery_city,
            o.delivery_state,
            o.delivery_postal_code,
            o.delivery_address_line,
            o.delivery_latitude,
            o.delivery_longitude

         FROM shop_orders so

         INNER JOIN shops s
            ON so.shop_id = s.id

         INNER JOIN orders o
            ON so.order_id = o.id

         WHERE so.id = ?
         AND so.delivery_boy_id = ?

         LIMIT 1`,
        [shopOrderId, deliveryBoyId]
    );

    if (rows.length === 0) {
        return null;
    }

    const order = rows[0];

    const [items] = await pool.execute(
        `SELECT
            id,
            product_id,
            product_name,
            product_image,
            unit,
            quantity,
            unit_price,
            discount_price,
            item_total

         FROM shop_order_items

         WHERE shop_order_id = ?

         ORDER BY id ASC`,
        [shopOrderId]
    );

    order.items = items;

    return order;
};

// ======================================
// ACCEPT ASSIGNED DELIVERY ORDER
// ======================================
export const acceptDeliveryBoyOrder = async (
    deliveryBoyId,
    shopOrderId
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT
                id,
                delivery_boy_id,
                delivery_status,
                order_status
             FROM shop_orders
             WHERE id = ?
             FOR UPDATE`,
            [shopOrderId]
        );

        if (rows.length === 0) {
            throw new Error("ORDER_NOT_FOUND");
        }

        const order = rows[0];

        if (
            ["cancelled", "completed"].includes(order.order_status)
        ) {
            throw new Error("ORDER_ALREADY_FINAL");
        }

        if (Number(order.delivery_boy_id) !== Number(deliveryBoyId)) {
            throw new Error("ORDER_NOT_ASSIGNED_TO_YOU");
        }

        if (order.delivery_status !== "assigned") {
            if (
                order.delivery_status === "accepted" &&
                order.order_status === "ready_for_pickup"
            ) {
                await connection.commit();
                return true;
            }
            throw new Error("ORDER_CANNOT_BE_ACCEPTED");
        }

        const [result] = await connection.execute(
            `UPDATE shop_orders
             SET delivery_status = 'accepted'
             WHERE id = ?
             AND delivery_boy_id = ?
             AND delivery_status = 'assigned'`,
            [shopOrderId, deliveryBoyId]
        );

        if (result.affectedRows !== 1) {
            throw new Error("ORDER_ACCEPT_FAILED");
        }

        // UPDATE ASSIGNMENT HISTORY
        await updateAssignmentHistory(connection, {
            shopOrderId,
            deliveryBoyId,
            previousStatus: "assigned",
            newStatus: "accepted"
        });

        await connection.commit();

        return true;

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};

// ======================================
// MARK DELIVERY ORDER AS PICKED UP
// ======================================
export const markDeliveryOrderAsPickedUp = async (
    deliveryBoyId,
    shopOrderId
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT
                id,
                delivery_boy_id,
                delivery_status,
                order_status
             FROM shop_orders
             WHERE id = ?
             FOR UPDATE`,
            [shopOrderId]
        );

        if (rows.length === 0) {
            throw new Error("ORDER_NOT_FOUND");
        }

        const order = rows[0];

        if (["cancelled", "completed"].includes(order.order_status)) {
            throw new Error("ORDER_ALREADY_FINAL");
        }

        if (Number(order.delivery_boy_id) !== Number(deliveryBoyId)) {
            throw new Error("ORDER_NOT_ASSIGNED_TO_YOU");
        }

        if (order.delivery_status === "picked_up") {
            await connection.commit();
            return true;
        }

        if (order.delivery_status !== "accepted") {
            throw new Error("ORDER_NOT_ACCEPTED");
        }

        if (order.order_status !== "ready_for_pickup") {
            throw new Error("ORDER_NOT_READY_FOR_PICKUP");
        }

        const [result] = await connection.execute(
            `UPDATE shop_orders
             SET
                delivery_status = 'picked_up',
                order_status = 'out_for_delivery'
             WHERE id = ?
             AND delivery_boy_id = ?
             AND delivery_status = 'accepted'`,
            [shopOrderId, deliveryBoyId]
        );

        if (result.affectedRows !== 1) {
            throw new Error("PICKUP_UPDATE_FAILED");
        }

        // UPDATE ASSIGNMENT HISTORY
        await updateAssignmentHistory(connection, {
            shopOrderId,
            deliveryBoyId,
            previousStatus: "accepted",
            newStatus: "picked_up"
        });

        await connection.commit();

        return true;

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};

// ======================================
// MARK DELIVERY ORDER AS IN TRANSIT
// ======================================
export const markDeliveryOrderAsInTransit = async (
    deliveryBoyId,
    shopOrderId
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT
                id,
                delivery_boy_id,
                delivery_status,
                order_status
             FROM shop_orders
             WHERE id = ?
             FOR UPDATE`,
            [shopOrderId]
        );

        if (rows.length === 0) {
            throw new Error("ORDER_NOT_FOUND");
        }

        const order = rows[0];

        if (["cancelled", "completed"].includes(order.order_status)) {
            throw new Error("ORDER_ALREADY_FINAL");
        }

        if (Number(order.delivery_boy_id) !== Number(deliveryBoyId)) {
            throw new Error("ORDER_NOT_ASSIGNED_TO_YOU");
        }

        if (order.delivery_status !== "picked_up") {
            if (
                order.delivery_status === "in_transit"
            ) {
                await connection.commit();
                return true;
            }
            throw new Error("ORDER_NOT_PICKED_UP");
        }

        const [result] = await connection.execute(
            `UPDATE shop_orders
             SET
                delivery_status = 'in_transit',
                order_status = 'out_for_delivery'
             WHERE id = ?
             AND delivery_boy_id = ?
             AND delivery_status = 'picked_up'`,
            [shopOrderId, deliveryBoyId]
        );

        if (result.affectedRows !== 1) {
            throw new Error("TRANSIT_UPDATE_FAILED");
        }

        // UPDATE ASSIGNMENT HISTORY
        await updateAssignmentHistory(connection, {
            shopOrderId,
            deliveryBoyId,
            previousStatus: "picked_up",
            newStatus: "in_transit"
        });

        await connection.commit();

        return true;

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};

// ======================================
// MARK DELIVERY ORDER AS DELIVERED
// ======================================
export const markDeliveryOrderAsDelivered = async (
    deliveryBoyId,
    shopOrderId
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT
                id,
                delivery_boy_id,
                delivery_status,
                order_id,
                order_status
             FROM shop_orders
             WHERE id = ?
             FOR UPDATE`,
            [shopOrderId]
        );

        if (rows.length === 0) {
            throw new Error("ORDER_NOT_FOUND");
        }

        const order = rows[0];

        if (order.order_status === "cancelled") {
            throw new Error("ORDER_ALREADY_FINAL");
        }

        if (Number(order.delivery_boy_id) !== Number(deliveryBoyId)) {
            throw new Error("ORDER_NOT_ASSIGNED_TO_YOU");
        }

        if (order.delivery_status !== "in_transit") {
            if (order.delivery_status === "delivered") {
                await connection.commit();
                return true;
            }
            throw new Error("ORDER_NOT_IN_TRANSIT");
        }

        const [result] = await connection.execute(
            `UPDATE shop_orders
             SET
                delivery_status = 'delivered',
                order_status = 'completed'
             WHERE id = ?
             AND delivery_boy_id = ?
             AND delivery_status = 'in_transit'`,
            [shopOrderId, deliveryBoyId]
        );

        if (result.affectedRows !== 1) {
            throw new Error("DELIVERY_UPDATE_FAILED");
        }

        // UPDATE ASSIGNMENT HISTORY
        await updateAssignmentHistory(connection, {
            shopOrderId,
            deliveryBoyId,
            previousStatus: "in_transit",
            newStatus: "delivered",
            completed: true
        });

        // ======================================
        // AUTOMATICALLY CREATE DELIVERY EARNINGS
        // ======================================
        await connection.execute(
            `INSERT INTO delivery_boy_earnings (
                delivery_boy_id,
                shop_order_id,
                base_amount,
                distance_bonus,
                incentive_amount
            )
            VALUES (?, ?, ?, 0.00, 0.00)`,
            [
                deliveryBoyId,
                shopOrderId,
                BASE_DELIVERY_EARNING
            ]
        );

        // MAKE DELIVERY BOY AVAILABLE AGAIN
        await connection.execute(
            `UPDATE delivery_boy_profiles
             SET is_available = 1
             WHERE delivery_boy_id = ?`,
            [deliveryBoyId]
        );

        const [remainingRows] = await connection.execute(
            `SELECT COUNT(*) AS remaining_count
             FROM shop_orders
             WHERE order_id = ?
             AND (
                order_status <> 'completed'
                OR delivery_status <> 'delivered'
             )`,
            [order.order_id]
        );

        if (Number(remainingRows[0]?.remaining_count || 0) === 0) {
            await connection.execute(
                `UPDATE orders
                 SET order_status = 'completed',
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?`,
                [order.order_id]
            );
        }

        await connection.commit();

        return true;

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};

// ======================================
// MARK DELIVERY ORDER AS FAILED
// ======================================
export const markDeliveryOrderAsFailed = async (
    deliveryBoyId,
    shopOrderId,
    failureReason
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // LOCK ORDER
        const [rows] = await connection.execute(
            `SELECT
                id,
                delivery_boy_id,
                delivery_status
             FROM shop_orders
             WHERE id = ?
             FOR UPDATE`,
            [shopOrderId]
        );

        if (rows.length === 0) {
            throw new Error("ORDER_NOT_FOUND");
        }

        const order = rows[0];

        if (order.delivery_status === "failed") {
            const [history] = await connection.execute(
                `SELECT id
                 FROM delivery_assignment_history
                 WHERE shop_order_id = ?
                 AND delivery_boy_id = ?
                 AND assignment_status = 'failed'
                 LIMIT 1`,
                [shopOrderId, deliveryBoyId]
            );
            if (history.length > 0) {
                await connection.commit();
                return false;
            }
        }

        // VERIFY DELIVERY BOY
        if (Number(order.delivery_boy_id) !== Number(deliveryBoyId)) {
            throw new Error("ORDER_NOT_ASSIGNED_TO_YOU");
        }

        // ONLY IN-TRANSIT ORDERS CAN FAIL
        if (order.delivery_status !== "in_transit") {
            throw new Error("ORDER_NOT_IN_TRANSIT");
        }

        // RECORD FAILURE NOTE
        const failureNote =
            `Delivery failed by delivery boy ${deliveryBoyId}: ${failureReason}`;

        const [result] = await connection.execute(
            `UPDATE shop_orders
             SET
                delivery_status = 'failed',
                order_status = 'ready_for_pickup',
                delivery_boy_id = NULL,
                notes = CONCAT_WS(
                    '\n',
                    NULLIF(notes, ''),
                    ?
                )
             WHERE id = ?
             AND delivery_boy_id = ?
             AND delivery_status = 'in_transit'`,
            [failureNote, shopOrderId, deliveryBoyId]
        );

        if (result.affectedRows !== 1) {
            throw new Error("DELIVERY_FAILURE_UPDATE_FAILED");
        }

        // UPDATE ASSIGNMENT HISTORY
        await updateAssignmentHistory(connection, {
            shopOrderId,
            deliveryBoyId,
            previousStatus: "in_transit",
            newStatus: "failed",
            failureReason,
            completed: true
        });

        // MAKE PREVIOUS DELIVERY BOY AVAILABLE AGAIN
        await connection.execute(
            `UPDATE delivery_boy_profiles
             SET is_available = 1
             WHERE delivery_boy_id = ?`,
            [deliveryBoyId]
        );

        await insertBackgroundJobOutboxEvent(connection, {
            eventType: "delivery_assignment",
            aggregateId: shopOrderId
        });

        await connection.commit();

        return true;

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};

export const rejectDeliveryBoyOrder = async (
    deliveryBoyId,
    shopOrderId,
    reason = null
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT id, delivery_boy_id, delivery_status
             FROM shop_orders
             WHERE id = ?
             FOR UPDATE`,
            [shopOrderId]
        );

        if (rows.length === 0) {
            throw new Error("ORDER_NOT_FOUND");
        }

        const order = rows[0];
        if (order.delivery_status !== "assigned") {
            if (
                order.delivery_status === "pending" &&
                order.delivery_boy_id === null
            ) {
                const [history] = await connection.execute(
                    `SELECT id
                     FROM delivery_assignment_history
                     WHERE shop_order_id = ?
                     AND delivery_boy_id = ?
                     AND assignment_status = 'rejected'
                     LIMIT 1`,
                    [shopOrderId, deliveryBoyId]
                );
                if (history.length > 0) {
                    await connection.commit();
                    return true;
                }
            }
            throw new Error("ORDER_CANNOT_BE_REJECTED");
        }
        if (Number(order.delivery_boy_id) !== Number(deliveryBoyId)) {
            throw new Error("ORDER_NOT_ASSIGNED_TO_YOU");
        }

        const [result] = await connection.execute(
            `UPDATE shop_orders
             SET delivery_status = 'pending',
                 delivery_boy_id = NULL,
                 order_status = 'ready_for_pickup',
                 notes = CONCAT_WS(
                    '\n',
                    NULLIF(notes, ''),
                    ?
                 )
             WHERE id = ?
             AND delivery_boy_id = ?
             AND delivery_status = 'assigned'`,
            [
                reason
                    ? `Delivery assignment rejected by delivery boy ${deliveryBoyId}: ${reason}`
                    : `Delivery assignment rejected by delivery boy ${deliveryBoyId}`,
                shopOrderId,
                deliveryBoyId
            ]
        );

        if (result.affectedRows !== 1) {
            throw new Error("ORDER_CANNOT_BE_REJECTED");
        }

        await updateAssignmentHistory(connection, {
            shopOrderId,
            deliveryBoyId,
            previousStatus: "assigned",
            newStatus: "rejected",
            failureReason: reason,
            completed: true
        });

        await connection.execute(
            `UPDATE delivery_boy_profiles
             SET is_available = 1
             WHERE delivery_boy_id = ?`,
            [deliveryBoyId]
        );

        await insertBackgroundJobOutboxEvent(connection, {
            eventType: "delivery_assignment",
            aggregateId: shopOrderId
        });

        await connection.commit();
        return true;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};
