
import pool from "../config/database.js";

// ======================================
// GET DELIVERY BOY EARNINGS SUMMARY
// ======================================
export const getDeliveryBoyEarningsSummary = async (
    deliveryBoyId,
    query = {}
) => {
    const where = ["delivery_boy_id = ?"];
    const params = [deliveryBoyId];
    if (query.date_from) {
        where.push("DATE(created_at) >= ?");
        params.push(query.date_from);
    }
    if (query.date_to) {
        where.push("DATE(created_at) <= ?");
        params.push(query.date_to);
    }
    const whereClause = `WHERE ${where.join(" AND ")}`;
    const [rows] = await pool.execute(
        `SELECT
            COUNT(*) AS total_deliveries,

            COALESCE(SUM(total_amount), 0) AS total_earnings,

            COALESCE(
                SUM(
                    CASE
                        WHEN payment_status = 'pending'
                        THEN total_amount
                        ELSE 0
                    END
                ),
                0
            ) AS pending_earnings,

            COALESCE(
                SUM(
                    CASE
                        WHEN payment_status = 'paid'
                        THEN total_amount
                        ELSE 0
                    END
                ),
                0
            ) AS paid_earnings

         FROM delivery_boy_earnings
         ${whereClause}`,
        params
    );
    const [periodRows] = await pool.execute(
        `SELECT
            COALESCE(SUM(CASE WHEN DATE(created_at) = CURRENT_DATE THEN total_amount ELSE 0 END), 0) AS today,
            COALESCE(SUM(CASE WHEN created_at >= DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 7 DAY) THEN total_amount ELSE 0 END), 0) AS week,
            COALESCE(SUM(CASE WHEN created_at >= DATE_FORMAT(CURRENT_TIMESTAMP, '%Y-%m-01') THEN total_amount ELSE 0 END), 0) AS month
         FROM delivery_boy_earnings
         WHERE delivery_boy_id = ?`,
        [deliveryBoyId]
    );
    return { ...rows[0], periods: periodRows[0] };
};

// ======================================
// GET DELIVERY BOY EARNINGS HISTORY
// ======================================
export const getDeliveryBoyEarningsHistory = async (
    deliveryBoyId,
    query = {}
) => {
    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 20);
    const offset = (page - 1) * limit;
    const conditions = ["dbe.delivery_boy_id = ?"];
    const params = [deliveryBoyId];
    if (query.date_from) {
        conditions.push("DATE(dbe.created_at) >= ?");
        params.push(query.date_from);
    }
    if (query.date_to) {
        conditions.push("DATE(dbe.created_at) <= ?");
        params.push(query.date_to);
    }
    if (query.payment_status) {
        conditions.push("dbe.payment_status = ?");
        params.push(query.payment_status);
    }
    const whereClause = `WHERE ${conditions.join(" AND ")}`;
    const [rows] = await pool.execute(
        `SELECT
            dbe.id AS earning_id,
            dbe.shop_order_id,
            so.shop_order_number,

            dbe.base_amount,
            dbe.distance_bonus,
            dbe.incentive_amount,
            dbe.total_amount,

            dbe.payment_status,
            dbe.paid_at,
            dbe.created_at

         FROM delivery_boy_earnings dbe

         INNER JOIN shop_orders so
            ON dbe.shop_order_id = so.id

         ${whereClause}
         ORDER BY dbe.created_at DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );
    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM delivery_boy_earnings dbe
         ${whereClause}`,
        params
    );
    const total = Number(countRows[0].total);
    return {
        items: rows,
        pagination: {
            page,
            limit,
            total,
            total_pages: Math.ceil(total / limit)
        }
    };
};

// ======================================
// GET SINGLE DELIVERY EARNING DETAILS
// ======================================
export const getDeliveryBoyEarningDetails = async (
    deliveryBoyId,
    earningId
) => {
    const [rows] = await pool.execute(
        `SELECT
            dbe.id AS earning_id,
            dbe.delivery_boy_id,
            dbe.shop_order_id,
            so.shop_order_number,

            dbe.base_amount,
            dbe.distance_bonus,
            dbe.incentive_amount,
            dbe.total_amount,

            dbe.payment_status,
            dbe.paid_at,
            dbe.created_at

         FROM delivery_boy_earnings dbe

         INNER JOIN shop_orders so
            ON dbe.shop_order_id = so.id

         WHERE dbe.delivery_boy_id = ?
         AND dbe.id = ?

         LIMIT 1`,
        [deliveryBoyId, earningId]
    );

    return rows[0] || null;
};

// ======================================
// GET ALL DELIVERY BOYS EARNINGS
// ADMIN
// ======================================
export const getAllDeliveryBoysEarnings = async () => {
    const [rows] = await pool.execute(
        `SELECT
            u.id AS delivery_boy_id,
            u.full_name,
            u.phone,

            COUNT(dbe.id) AS total_deliveries,

            COALESCE(SUM(dbe.total_amount), 0)
                AS total_earnings,

            COALESCE(
                SUM(
                    CASE
                        WHEN dbe.payment_status = 'pending'
                        THEN dbe.total_amount
                        ELSE 0
                    END
                ),
                0
            ) AS pending_earnings,

            COALESCE(
                SUM(
                    CASE
                        WHEN dbe.payment_status = 'paid'
                        THEN dbe.total_amount
                        ELSE 0
                    END
                ),
                0
            ) AS paid_earnings

         FROM users u

         LEFT JOIN delivery_boy_earnings dbe
            ON u.id = dbe.delivery_boy_id

         WHERE u.role = 'delivery_boy'

         GROUP BY
            u.id,
            u.full_name,
            u.phone

         ORDER BY pending_earnings DESC`
    );

    return rows;
};

// ======================================
// GET SINGLE DELIVERY BOY EARNINGS
// ADMIN
// ======================================
export const getAdminDeliveryBoyEarnings = async (
    deliveryBoyId
) => {
    const [rows] = await pool.execute(
        `SELECT
            u.id AS delivery_boy_id,
            u.full_name,
            u.phone,

            COUNT(dbe.id) AS total_deliveries,

            COALESCE(SUM(dbe.total_amount), 0)
                AS total_earnings,

            COALESCE(
                SUM(
                    CASE
                        WHEN dbe.payment_status = 'pending'
                        THEN dbe.total_amount
                        ELSE 0
                    END
                ),
                0
            ) AS pending_earnings,

            COALESCE(
                SUM(
                    CASE
                        WHEN dbe.payment_status = 'paid'
                        THEN dbe.total_amount
                        ELSE 0
                    END
                ),
                0
            ) AS paid_earnings

         FROM users u

         LEFT JOIN delivery_boy_earnings dbe
            ON u.id = dbe.delivery_boy_id

         WHERE u.id = ?
         AND u.role = 'delivery_boy'

         GROUP BY
            u.id,
            u.full_name,
            u.phone

         LIMIT 1`,
        [deliveryBoyId]
    );

    return rows[0] || null;
};
