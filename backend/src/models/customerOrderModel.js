
import pool from "../config/database.js";
import {
    createRefundRecord
} from "./refundModel.js";

// ======================================
// GET CUSTOMER ORDER HISTORY
// ======================================
export const getCustomerOrderHistory = async (
    customerId,
    page = 1,
    limit = 10
) => {
    const offset = (page - 1) * limit;

    const [rows] = await pool.execute(
        `SELECT
            o.id AS order_id,
            o.order_number,
            o.subtotal,
            o.delivery_fee,
            o.discount_amount,
            o.total_amount,
            o.payment_method,
            o.payment_status,
            o.order_status,
            o.created_at,
            COUNT(DISTINCT so.id) AS total_shop_orders
         FROM orders o
         LEFT JOIN shop_orders so ON o.id = so.order_id
         WHERE o.customer_id = ?
         GROUP BY o.id
         ORDER BY o.created_at DESC
         LIMIT ? OFFSET ?`,
        [customerId, limit, offset]
    );

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM orders
         WHERE customer_id = ?`,
        [customerId]
    );

    return {
        orders: rows,
        pagination: {
            total: countRows[0].total,
            page,
            limit,
            totalPages: Math.ceil(countRows[0].total / limit)
        }
    };
};

// ======================================
// GET CUSTOMER ORDER DETAILS
// ======================================
export const getCustomerOrderDetails = async (
    customerId,
    orderId
) => {
    const [orderRows] = await pool.execute(
        `SELECT
            id AS order_id,
            customer_id,
            order_number,
            delivery_full_name,
            delivery_phone,
            delivery_address_line,
            delivery_landmark,
            delivery_city,
            delivery_state,
            delivery_postal_code,
            delivery_latitude,
            delivery_longitude,
            subtotal,
            delivery_fee,
            discount_amount,
            total_amount,
            payment_method,
            payment_status,
            order_status,
            notes,
            created_at,
            updated_at
         FROM orders
         WHERE id = ? AND customer_id = ?
         LIMIT 1`,
        [orderId, customerId]
    );

    if (orderRows.length === 0) {
        return null;
    }

    const order = orderRows[0];

    const [shopOrderRows] = await pool.execute(
        `SELECT
            so.id AS shop_order_id,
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
            s.shop_name,
            s.shop_image,
            s.phone AS shop_phone
         FROM shop_orders so
         INNER JOIN shops s ON so.shop_id = s.id
         WHERE so.order_id = ?
         ORDER BY so.created_at ASC`,
        [orderId]
    );

    for (const shopOrder of shopOrderRows) {
        const [itemRows] = await pool.execute(
            `SELECT
                soi.id AS order_item_id,
                soi.product_id,
                soi.product_name,
                soi.product_image,
                soi.unit,
                soi.quantity,
                soi.unit_price,
                soi.discount_price,
                soi.item_subtotal,
                soi.item_discount,
                soi.item_total,
                soi.created_at
             FROM shop_order_items soi
             WHERE soi.shop_order_id = ?
             ORDER BY soi.id ASC`,
            [shopOrder.shop_order_id]
        );

        shopOrder.items = itemRows;
    }

    order.shop_orders = shopOrderRows;

    return order;
};

// ======================================
// CANCEL CUSTOMER ORDER
// WITH REFUND RESERVATION AND STOCK RESTORATION
// ======================================
export const cancelCustomerOrder = async (
    customerId,
    orderId,
    reason
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // ======================================
        // 1. LOCK PAYMENT RECORDS FIRST
        // ======================================
        const [paymentRows] = await connection.execute(
            `SELECT
                id,
                order_id,
                customer_id,
                razorpay_payment_id,
                amount,
                currency,
                payment_status
             FROM payments
             WHERE order_id = ?
               AND customer_id = ?
             ORDER BY id
             FOR UPDATE`,
            [orderId, customerId]
        );

        // ======================================
        // 2. LOCK PARENT ORDER
        // ======================================
        const [orderRows] = await connection.execute(
            `SELECT
                id,
                payment_method,
                payment_status,
                order_status,
                total_amount
             FROM orders
             WHERE id = ?
               AND customer_id = ?
             LIMIT 1
             FOR UPDATE`,
            [orderId, customerId]
        );

        if (orderRows.length === 0) {
            const error = new Error("ORDER_NOT_FOUND");
            error.statusCode = 404;
            throw error;
        }

        const order = orderRows[0];

        if (
            ["cancelled", "completed"].includes(
                order.order_status
            )
        ) {
            throw new Error("ORDER_CANNOT_BE_CANCELLED");
        }

        // ======================================
        // 3. IDENTIFY PAID ONLINE PAYMENT
        // ======================================
        let paidPayment = null;

        if (order.payment_method === "online") {
            paidPayment = paymentRows.find(
                payment => payment.payment_status === "paid"
            ) || null;

            if (
                order.payment_status === "paid" &&
                !paidPayment
            ) {
                throw new Error(
                    "PAID_PAYMENT_RECORD_NOT_FOUND"
                );
            }

            if (
                paidPayment &&
                !paidPayment.razorpay_payment_id
            ) {
                throw new Error(
                    "RAZORPAY_PAYMENT_ID_NOT_FOUND"
                );
            }

            if (
                order.payment_status === "refunded"
            ) {
                throw new Error("ORDER_ALREADY_REFUNDED");
            }
        }

        // ======================================
        // 4. LOCK ALL SHOP ORDERS
        // ======================================
        const [shopOrders] = await connection.execute(
            `SELECT
                id,
                order_status,
                delivery_status,
                delivery_boy_id
             FROM shop_orders
             WHERE order_id = ?
             ORDER BY id
             FOR UPDATE`,
            [orderId]
        );

        if (shopOrders.length === 0) {
            throw new Error("NO_SHOP_ORDERS_FOUND");
        }

        const activeOrders = shopOrders.filter(
            item => item.order_status !== "cancelled"
        );

        if (activeOrders.length === 0) {
            throw new Error("ALL_SHOP_ORDERS_ALREADY_CANCELLED");
        }

        // ======================================
        // 5. CHECK CANCELLATION ELIGIBILITY
        // ======================================
        const allowedStatuses = [
            "pending",
            "confirmed",
            "processing",
            "ready_for_pickup"
        ];

        for (const shopOrder of activeOrders) {
            if (
                !allowedStatuses.includes(
                    shopOrder.order_status
                ) ||
                [
                    "picked_up",
                    "in_transit",
                    "delivered"
                ].includes(shopOrder.delivery_status)
            ) {
                throw new Error(
                    "ORDER_CANCELLATION_NOT_ALLOWED"
                );
            }
        }

        // ======================================
        // 6. CREATE REFUND RECORD IF PAYMENT PAID
        // ======================================
        let refundId = null;
        let refundAmount = null;

        if (paidPayment) {
            const [existingRefunds] = await connection.execute(
                `SELECT id
                 FROM refunds
                 WHERE payment_id = ?
                 LIMIT 1
                 FOR UPDATE`,
                [paidPayment.id]
            );

            if (existingRefunds.length > 0) {
                throw new Error("REFUND_ALREADY_EXISTS");
            }

            refundAmount = Number(paidPayment.amount);

            if (
                !Number.isFinite(refundAmount) ||
                refundAmount <= 0
            ) {
                throw new Error("INVALID_REFUND_AMOUNT");
            }

            refundId = await createRefundRecord(
                connection,
                {
                    orderId,
                    paymentId: paidPayment.id,
                    customerId,
                    refundAmount,
                    reason
                }
            );
        }

        // ======================================
        // 7. RESTORE PRODUCT STOCK
        // ======================================
        for (const shopOrder of activeOrders) {
            const [items] = await connection.execute(
                `SELECT
                    product_id,
                    quantity
                 FROM shop_order_items
                 WHERE shop_order_id = ?
                 ORDER BY product_id
                 FOR UPDATE`,
                [shopOrder.id]
            );

            for (const item of items) {
                const [stockResult] = await connection.execute(
                    `UPDATE products
                     SET
                        stock_quantity = stock_quantity + ?,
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

                if (stockResult.affectedRows === 0) {
                    throw new Error(
                        "PRODUCT_STOCK_RESTORATION_FAILED"
                    );
                }
            }

            // ======================================
            // 8. CANCEL SHOP ORDER
            // ======================================
            await connection.execute(
                `UPDATE shop_orders
                 SET order_status = 'cancelled',
                     delivery_status = CASE
                        WHEN delivery_status IN ('assigned', 'accepted')
                            THEN 'cancelled'
                        ELSE delivery_status
                     END,
                     delivery_boy_id = CASE
                        WHEN delivery_status IN ('assigned', 'accepted')
                            THEN NULL
                        ELSE delivery_boy_id
                     END
                 WHERE id = ?`,
                [shopOrder.id]
            );

            if (
                shopOrder.delivery_boy_id !== null &&
                ["assigned", "accepted"].includes(
                    shopOrder.delivery_status
                )
            ) {
                await connection.execute(
                    `UPDATE delivery_boy_profiles
                     SET is_available = 1
                     WHERE delivery_boy_id = ?`,
                    [shopOrder.delivery_boy_id]
                );
            }
        }

        // ======================================
        // 9. CANCEL PARENT ORDER
        // ======================================
        await connection.execute(
            `UPDATE orders
             SET order_status = 'cancelled'
             WHERE id = ?
               AND customer_id = ?`,
            [orderId, customerId]
        );

        // ======================================
        // 10. COMMIT DATABASE TRANSACTION
        // ======================================
        await connection.commit();

        return {
            orderId: Number(orderId),
            orderStatus: "cancelled",
            cancelledShopOrders: activeOrders.length,
            refundRequired: Boolean(paidPayment),
            refundId,
            refundAmount,
            razorpayPaymentId:
                paidPayment?.razorpay_payment_id || null,
            currency: paidPayment?.currency || null,
            reason: reason || null
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};
