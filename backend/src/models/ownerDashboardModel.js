import pool from "../config/database.js";

export const getOwnerDashboardSummary = async (ownerId) => {
    const [orderRows] = await pool.execute(
        `SELECT
            COUNT(so.id) AS total_orders,
            COALESCE(SUM(so.created_at >= CURDATE()), 0) AS today_orders,
            COALESCE(SUM(so.order_status IN (
                'pending', 'confirmed', 'processing', 'ready_for_pickup'
            )), 0) AS pending_orders,
            COALESCE(SUM(so.order_status = 'completed'), 0) AS completed_orders,
            COALESCE(SUM(so.order_status = 'cancelled'), 0) AS cancelled_orders,
            COALESCE(SUM(
                CASE
                    WHEN so.order_status = 'completed'
                     AND so.created_at >= CURDATE()
                    THEN so.total_amount ELSE 0
                END
            ), 0) AS today_revenue,
            COALESCE(SUM(
                CASE WHEN so.order_status = 'completed'
                    THEN so.total_amount ELSE 0
                END
            ), 0) AS total_revenue
         FROM shops s
         LEFT JOIN shop_orders so ON so.shop_id = s.id
         WHERE s.shop_owner_id = ?`,
        [ownerId]
    );

    const [shopRows] = await pool.execute(
        `SELECT COUNT(*) AS total_shops
         FROM shops
         WHERE shop_owner_id = ?`,
        [ownerId]
    );

    const [inventoryRows] = await pool.execute(
        `SELECT
            COUNT(p.id) AS total_products,
            COALESCE(SUM(p.stock_quantity), 0) AS total_stock_quantity,
            COALESCE(SUM(
                p.stock_quantity > 0
                AND p.stock_quantity <= 5
                AND p.status != 'inactive'
            ), 0) AS low_stock_products,
            COALESCE(SUM(
                p.stock_quantity = 0
                AND p.status != 'inactive'
            ), 0) AS out_of_stock_products
         FROM products p
         INNER JOIN shops s ON s.id = p.shop_id
         WHERE s.shop_owner_id = ?`,
        [ownerId]
    );

    const normalize = (row) => Object.fromEntries(
        Object.entries(row).map(([key, value]) => [key, Number(value || 0)])
    );

    return {
        ...normalize(orderRows[0]),
        ...normalize(shopRows[0]),
        ...normalize(inventoryRows[0])
    };
};
