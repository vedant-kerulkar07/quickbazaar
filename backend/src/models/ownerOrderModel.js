
import pool from "../config/database.js";
import { insertBackgroundJobOutboxEvent } from "./backgroundJobOutboxModel.js";

// ======================================
// GET SHOP OWNER ORDERS
// ======================================
export const getOwnerOrders = async (
    ownerId,
    {
        shopId = null,
        status = "",
        search = "",
        dateFrom = "",
        dateTo = "",
        page = 1,
        limit = 10
    } = {}
) => {
    const offset = (page - 1) * limit;

    let whereClause = "WHERE s.shop_owner_id = ?";
    const params = [ownerId];

    if (shopId) {
        whereClause += " AND so.shop_id = ?";
        params.push(shopId);
    }

    if (status) {
        whereClause += " AND so.order_status = ?";
        params.push(status);
    }

    if (search) {
        whereClause += ` AND (
            so.shop_order_number LIKE ?
            OR o.order_number LIKE ?
            OR o.delivery_full_name LIKE ?
            OR o.delivery_phone LIKE ?
        )`;
        const term = `%${search}%`;
        params.push(term, term, term, term);
    }

    if (dateFrom) {
        whereClause += " AND so.created_at >= ?";
        params.push(`${dateFrom} 00:00:00`);
    }

    if (dateTo) {
        whereClause += " AND so.created_at < DATE_ADD(?, INTERVAL 1 DAY)";
        params.push(`${dateTo} 00:00:00`);
    }

    const [rows] = await pool.execute(
        `SELECT
            so.id AS shop_order_id,
            so.order_id,
            so.shop_id,
            so.shop_order_number,
            so.order_type,
            so.scheduled_delivery_at,
            so.subtotal,
            so.delivery_fee,
            so.discount_amount,
            so.total_amount,
            so.order_status,
            so.delivery_status,
            so.created_at,
            s.shop_name,
            o.order_number,
            o.customer_id,
            o.delivery_full_name,
            o.delivery_phone,
            o.delivery_city,
            o.delivery_state,
            o.delivery_postal_code,
            o.payment_method,
            o.payment_status

         FROM shop_orders so

         INNER JOIN shops s
            ON so.shop_id = s.id

         INNER JOIN orders o
            ON so.order_id = o.id

         ${whereClause}

         ORDER BY so.created_at DESC

         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM shop_orders so
         INNER JOIN shops s ON so.shop_id = s.id
         INNER JOIN orders o ON so.order_id = o.id
         ${whereClause}`,
        params
    );

    return {
        orders: rows,
        pagination: {
            total: countRows[0].total,
            page,
            limit,
            totalPages: Math.ceil(
                countRows[0].total / limit
            )
        }
    };
};

// ======================================
// GET SHOP OWNER ORDER DETAILS
// ======================================
export const getOwnerOrderDetails = async (
    ownerId,
    shopOrderId
) => {
    const [orderRows] = await pool.execute(
        `SELECT
            so.id AS shop_order_id,
            so.order_id,
            so.shop_id,
            so.shop_order_number,
            so.order_type,
            so.scheduled_slot_id,
            so.scheduled_delivery_at,
            so.subtotal,
            so.delivery_fee,
            so.discount_amount,
            so.total_amount,
            so.order_status,
            so.delivery_status,
            so.delivery_boy_id,
            so.notes,
            so.created_at,
            so.updated_at,
            s.shop_name,
            s.phone AS shop_phone,
            o.order_number,
            o.customer_id,
            o.delivery_full_name,
            o.delivery_phone,
            o.delivery_address_line,
            o.delivery_landmark,
            o.delivery_city,
            o.delivery_state,
            o.delivery_postal_code,
            o.delivery_latitude,
            o.delivery_longitude,
            o.payment_method,
            o.payment_status

         FROM shop_orders so

         INNER JOIN shops s
            ON so.shop_id = s.id

         INNER JOIN orders o
            ON so.order_id = o.id

         WHERE so.id = ?
         AND s.shop_owner_id = ?

         LIMIT 1`,
        [shopOrderId, ownerId]
    );

    if (orderRows.length === 0) {
        return null;
    }

    const order = orderRows[0];

    const [itemRows] = await pool.execute(
        `SELECT
            id AS order_item_id,
            product_id,
            product_name,
            product_image,
            unit,
            quantity,
            unit_price,
            discount_price,
            item_subtotal,
            item_discount,
            item_total

         FROM shop_order_items
         WHERE shop_order_id = ?
         ORDER BY id ASC`,
        [shopOrderId]
    );

    order.items = itemRows;

    return order;
};

// ======================================
// UPDATE SHOP ORDER STATUS
// WITH TRANSACTION AND STOCK RESTORATION
// ======================================
export const updateOwnerOrderStatus = async (
    ownerId,
    shopOrderId,
    status
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // ======================================
        // LOCK AND VERIFY ORDER OWNERSHIP
        // ======================================
        const [orderRows] = await connection.execute(
            `SELECT
                so.id,
                so.order_status,
                so.delivery_status,
                so.delivery_boy_id

             FROM shop_orders so

             INNER JOIN shops s
                ON so.shop_id = s.id

             WHERE so.id = ?
             AND s.shop_owner_id = ?

             FOR UPDATE`,
            [shopOrderId, ownerId]
        );

        if (orderRows.length === 0) {
            throw new Error("ORDER_NOT_FOUND");
        }

        const order = orderRows[0];

        // ======================================
        // PREVENT FINAL ORDER UPDATES
        // ======================================
        if (
            ["completed", "cancelled"].includes(
                order.order_status
            )
        ) {
            throw new Error("ORDER_ALREADY_FINAL");
        }

        const allowedTransitions = {
            pending: ["confirmed", "cancelled"],
            confirmed: ["processing", "cancelled"],
            processing: ["ready_for_pickup", "cancelled"],
            ready_for_pickup: []
        };
        if (!allowedTransitions[order.order_status]?.includes(status)) {
            throw new Error(
                `Cannot change order status from ${order.order_status} to ${status}`
            );
        }

        // ======================================
        // VERIFY DELIVERY STATUS
        // ======================================
        if (
            status === "cancelled" &&
            [
                "picked_up",
                "in_transit",
                "delivered"
            ].includes(order.delivery_status)
        ) {
            throw new Error("DELIVERY_ALREADY_STARTED");
        }

        // ======================================
        // RESTORE PRODUCT STOCK ON CANCELLATION
        // ======================================
        if (status === "cancelled") {

            const [items] = await connection.execute(
                `SELECT
                    product_id,
                    quantity

                 FROM shop_order_items

                 WHERE shop_order_id = ?

                 ORDER BY product_id ASC

                 FOR UPDATE`,
                [shopOrderId]
            );

            for (const item of items) {

                await connection.execute(
                    `UPDATE products

                     SET
                        stock_quantity =
                            stock_quantity + ?,

                        status = CASE
                            WHEN status = 'out_of_stock'
                            THEN 'active'
                            ELSE status
                        END

                     WHERE id = ?`,
                    [
                        item.quantity,
                        item.product_id
                    ]
                );
            }
        }

        // ======================================
        // UPDATE ORDER STATUS
        // ======================================
        const [result] = await connection.execute(
            `UPDATE shop_orders
             SET order_status = ?,
                 delivery_status = CASE
                    WHEN ? = 'cancelled'
                     AND delivery_status IN ('assigned', 'accepted')
                        THEN 'cancelled'
                    ELSE delivery_status
                 END,
                 delivery_boy_id = CASE
                    WHEN ? = 'cancelled'
                     AND delivery_status IN ('assigned', 'accepted')
                        THEN NULL
                    ELSE delivery_boy_id
                 END
             WHERE id = ?`,
            [status, status, status, shopOrderId]
        );

        if (result.affectedRows === 0) {
            throw new Error("ORDER_UPDATE_FAILED");
        }

        if (
            status === "cancelled" &&
            ["assigned", "accepted"].includes(order.delivery_status) &&
            order.delivery_boy_id !== null
        ) {
            await connection.execute(
                `UPDATE delivery_boy_profiles
                 SET is_available = 1
                 WHERE delivery_boy_id = ?`,
                [order.delivery_boy_id]
            );
        }

        if (status === "ready_for_pickup") {
            await insertBackgroundJobOutboxEvent(connection, {
                eventType: "delivery_assignment",
                aggregateId: shopOrderId
            });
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
