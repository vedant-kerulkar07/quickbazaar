import pool from "../config/database.js";

export const getCustomerNotificationEvents = async (customerId) => {
    const [orderRows] = await pool.execute(
        `SELECT
            id AS resource_id,
            order_number AS reference,
            order_status AS status,
            updated_at AS occurred_at
         FROM orders
         WHERE customer_id = ?
           AND updated_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
         ORDER BY updated_at DESC
         LIMIT 100`,
        [customerId]
    );

    const [paymentRows] = await pool.execute(
        `SELECT
            p.id AS resource_id,
            p.payment_status AS status,
            p.amount,
            p.currency,
            p.updated_at AS occurred_at,
            o.order_number AS reference
         FROM payments p
         INNER JOIN orders o ON o.id = p.order_id
         WHERE p.customer_id = ?
           AND p.updated_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
         ORDER BY p.updated_at DESC
         LIMIT 100`,
        [customerId]
    );

    const [refundRows] = await pool.execute(
        `SELECT
            r.id AS resource_id,
            r.refund_status AS status,
            r.refund_amount AS amount,
            r.updated_at AS occurred_at,
            o.order_number AS reference
         FROM refunds r
         INNER JOIN orders o ON o.id = r.order_id
         WHERE r.customer_id = ?
           AND r.updated_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
         ORDER BY r.updated_at DESC
         LIMIT 100`,
        [customerId]
    );

    const [deliveryRows] = await pool.execute(
        `SELECT
            so.id AS resource_id,
            so.shop_order_number AS reference,
            so.delivery_status AS status,
            so.updated_at AS occurred_at,
            s.shop_name
         FROM shop_orders so
         INNER JOIN orders o ON o.id = so.order_id
         INNER JOIN shops s ON s.id = so.shop_id
         WHERE o.customer_id = ?
           AND so.updated_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
           AND so.delivery_status != 'pending'
         ORDER BY so.updated_at DESC
         LIMIT 100`,
        [customerId]
    );

    const notifications = [
        ...orderRows.map((row) => ({
            id: `order-${row.resource_id}-${row.status}`,
            type: "order_update",
            title: "Order status",
            message: `${row.reference} is currently ${row.status.replaceAll("_", " ")}.`,
            occurred_at: row.occurred_at,
            resource_id: Number(row.resource_id)
        })),
        ...paymentRows.map((row) => ({
            id: `payment-${row.resource_id}-${row.status}`,
            type: "payment_update",
            title: "Payment status",
            message: `Payment for ${row.reference} is currently ${row.status}.`,
            occurred_at: row.occurred_at,
            resource_id: Number(row.resource_id)
        })),
        ...refundRows.map((row) => ({
            id: `refund-${row.resource_id}-${row.status}`,
            type: "refund_update",
            title: "Refund status",
            message: `Refund for ${row.reference} is currently ${row.status}.`,
            occurred_at: row.occurred_at,
            resource_id: Number(row.resource_id)
        })),
        ...deliveryRows.map((row) => ({
            id: `delivery-${row.resource_id}-${row.status}`,
            type: "delivery_update",
            title: "Delivery status",
            message: `${row.reference} from ${row.shop_name} is currently ${row.status.replaceAll("_", " ")}.`,
            occurred_at: row.occurred_at,
            resource_id: Number(row.resource_id)
        }))
    ];

    return notifications.sort(
        (left, right) =>
            new Date(right.occurred_at).getTime() -
            new Date(left.occurred_at).getTime()
    );
};
