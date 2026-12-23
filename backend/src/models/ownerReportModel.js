import pool from "../config/database.js";

const dateWhere = (dateFrom, dateTo, alias = "so") => {
    let where = "";
    const params = [];
    if (dateFrom) {
        where += ` AND ${alias}.created_at >= ?`;
        params.push(`${dateFrom} 00:00:00`);
    }
    if (dateTo) {
        where += ` AND ${alias}.created_at < DATE_ADD(?, INTERVAL 1 DAY)`;
        params.push(`${dateTo} 00:00:00`);
    }
    return { where, params };
};

export const getOwnerReports = async (ownerId, { dateFrom, dateTo }) => {
    const filter = dateWhere(dateFrom, dateTo);
    const [summaryRows] = await pool.execute(
        `SELECT
            COUNT(*) AS total_orders,
            COALESCE(SUM(so.order_status = 'completed'), 0) AS completed_orders,
            COALESCE(SUM(so.order_status = 'cancelled'), 0) AS cancelled_orders,
            COALESCE(SUM(so.order_status IN (
                'pending', 'confirmed', 'processing', 'ready_for_pickup'
            )), 0) AS pending_orders,
            COALESCE(SUM(
                CASE WHEN so.order_status = 'completed'
                    THEN so.total_amount ELSE 0
                END
            ), 0) AS total_revenue,
            COALESCE(AVG(
                CASE WHEN so.order_status = 'completed'
                    THEN so.total_amount ELSE NULL
                END
            ), 0) AS average_order_value
         FROM shop_orders so
         INNER JOIN shops s ON s.id = so.shop_id
         WHERE s.shop_owner_id = ? ${filter.where}`,
        [ownerId, ...filter.params]
    );

    const [dailyRows] = await pool.execute(
        `SELECT
            DATE(so.created_at) AS period,
            COUNT(*) AS orders,
            COALESCE(SUM(
                CASE WHEN so.order_status = 'completed'
                    THEN so.total_amount ELSE 0
                END
            ), 0) AS revenue
         FROM shop_orders so
         INNER JOIN shops s ON s.id = so.shop_id
         WHERE s.shop_owner_id = ? ${filter.where}
         GROUP BY DATE(so.created_at)
         ORDER BY period ASC`,
        [ownerId, ...filter.params]
    );

    const [statusRows] = await pool.execute(
        `SELECT so.order_status AS status, COUNT(*) AS count
         FROM shop_orders so
         INNER JOIN shops s ON s.id = so.shop_id
         WHERE s.shop_owner_id = ? ${filter.where}
         GROUP BY so.order_status
         ORDER BY count DESC`,
        [ownerId, ...filter.params]
    );

    const [productRows] = await pool.execute(
        `SELECT
            soi.product_id,
            soi.product_name,
            SUM(soi.quantity) AS quantity,
            SUM(soi.item_total) AS revenue
         FROM shop_order_items soi
         INNER JOIN shop_orders so ON so.id = soi.shop_order_id
         INNER JOIN shops s ON s.id = so.shop_id
         WHERE s.shop_owner_id = ?
           AND so.order_status = 'completed'
           ${filter.where}
         GROUP BY soi.product_id, soi.product_name
         ORDER BY revenue DESC, quantity DESC
         LIMIT 10`,
        [ownerId, ...filter.params]
    );

    const summary = Object.fromEntries(
        Object.entries(summaryRows[0]).map(([key, value]) => [key, Number(value || 0)])
    );

    return {
        summary,
        dailySales: dailyRows,
        orderStatusDistribution: statusRows,
        productPerformance: productRows
    };
};
