import pool from "../config/database.js";

export const getDeliveryHistory = async (
    deliveryBoyId,
    filters
) => {
    const offset = (filters.page - 1) * filters.limit;
    const conditions = ["dah.delivery_boy_id = ?"];
    const params = [deliveryBoyId];

    if (filters.status) {
        conditions.push("dah.assignment_status = ?");
        params.push(filters.status);
    }
    if (filters.dateFrom) {
        conditions.push("DATE(dah.assigned_at) >= ?");
        params.push(filters.dateFrom);
    }
    if (filters.dateTo) {
        conditions.push("DATE(dah.assigned_at) <= ?");
        params.push(filters.dateTo);
    }

    const whereClause = `WHERE ${conditions.join(" AND ")}`;
    const [rows] = await pool.execute(
        `SELECT
            dah.id AS history_id,
            dah.shop_order_id,
            so.shop_order_number,
            so.delivery_status,
            so.order_status,
            dah.assignment_status,
            dah.failure_reason,
            dah.assigned_at,
            dah.completed_at,
            s.shop_name,
            s.address_line AS shop_address,
            s.city AS shop_city,
            dbe.base_amount,
            dbe.distance_bonus,
            dbe.incentive_amount,
            dbe.total_amount,
            dbe.payment_status,
            dbe.paid_at
         FROM delivery_assignment_history dah
         INNER JOIN shop_orders so
            ON so.id = dah.shop_order_id
         INNER JOIN shops s
            ON s.id = so.shop_id
         LEFT JOIN delivery_boy_earnings dbe
            ON dbe.delivery_boy_id = dah.delivery_boy_id
            AND dbe.shop_order_id = dah.shop_order_id
         ${whereClause}
         ORDER BY dah.assigned_at DESC, dah.id DESC
         LIMIT ? OFFSET ?`,
        [...params, filters.limit, offset]
    );

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM delivery_assignment_history dah
         INNER JOIN shop_orders so
            ON so.id = dah.shop_order_id
         ${whereClause}`,
        params
    );

    const total = Number(countRows[0].total);
    return {
        items: rows,
        pagination: {
            page: filters.page,
            limit: filters.limit,
            total,
            total_pages: Math.ceil(total / filters.limit)
        }
    };
};
