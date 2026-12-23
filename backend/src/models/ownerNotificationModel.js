import pool from "../config/database.js";

export const getOwnerNotifications = async (ownerId) => {
    const [orderRows] = await pool.execute(
        `SELECT
            so.id AS shop_order_id,
            so.shop_order_number,
            so.order_status,
            so.created_at,
            so.updated_at,
            (so.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)) AS is_recent_order,
            s.shop_name
         FROM shop_orders so
         INNER JOIN shops s ON s.id = so.shop_id
         WHERE s.shop_owner_id = ?
           AND (
                so.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
                OR (
                    so.order_status = 'cancelled'
                    AND so.updated_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
                )
           )
         ORDER BY so.created_at DESC
         LIMIT 100`,
        [ownerId]
    );

    const [inventoryRows] = await pool.execute(
        `SELECT
            p.id AS product_id,
            p.product_name,
            p.stock_quantity,
            p.unit,
            s.shop_name
         FROM products p
         INNER JOIN shops s ON s.id = p.shop_id
         WHERE s.shop_owner_id = ?
           AND p.status != 'inactive'
           AND p.stock_quantity <= 5
         ORDER BY p.stock_quantity ASC, p.product_name ASC
         LIMIT 50`,
        [ownerId]
    );

    const [shopRows] = await pool.execute(
        `SELECT id, shop_name, status
         FROM shops
         WHERE shop_owner_id = ?
           AND status != 'active'
         ORDER BY created_at DESC
         LIMIT 50`,
        [ownerId]
    );

    const notifications = [];
    for (const order of orderRows) {
        if (Number(order.is_recent_order) === 1) {
            notifications.push({
                id: `order-${order.shop_order_id}-created`,
                type: "new_order",
                severity: "info",
                title: "Order received",
                message: `${order.shop_order_number || `Order #${order.shop_order_id}`} · ${order.shop_name}`,
                occurred_at: order.created_at,
                resource_id: Number(order.shop_order_id)
            });
        }
        if (order.order_status === "cancelled") {
            notifications.push({
                id: `order-${order.shop_order_id}-cancelled`,
                type: "order_cancelled",
                severity: "warning",
                title: "Order cancelled",
                message: `${order.shop_order_number || `Order #${order.shop_order_id}`} · ${order.shop_name}`,
                occurred_at: order.updated_at,
                resource_id: Number(order.shop_order_id)
            });
        }
    }

    for (const product of inventoryRows) {
        notifications.push({
            id: `product-${product.product_id}-stock`,
            type: Number(product.stock_quantity) === 0 ? "out_of_stock" : "low_stock",
            severity: Number(product.stock_quantity) === 0 ? "critical" : "warning",
            title: Number(product.stock_quantity) === 0 ? "Product out of stock" : "Low stock alert",
            message: `${product.product_name} · ${product.shop_name} · ${product.stock_quantity} ${product.unit}`,
            occurred_at: null,
            resource_id: Number(product.product_id)
        });
    }

    for (const shop of shopRows) {
        notifications.push({
            id: `shop-${shop.id}-status`,
            type: "shop_status",
            severity: "warning",
            title: "Shop status requires attention",
            message: `${shop.shop_name} · ${shop.status}`,
            occurred_at: null,
            resource_id: Number(shop.id)
        });
    }

    return notifications.sort((a, b) => {
        if (!a.occurred_at) return b.occurred_at ? 1 : 0;
        if (!b.occurred_at) return -1;
        return new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime();
    });
};
