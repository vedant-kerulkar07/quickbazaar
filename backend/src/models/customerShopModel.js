
import pool from "../config/database.js";

// ======================================
// GET CUSTOMER SHOPS
// ======================================
export const getCustomerShops = async ({
    search = "",
    city = "",
    page = 1,
    limit = 10
}) => {
    const offset = (page - 1) * limit;

    let whereClause = `
        FROM shops s
        WHERE s.status = 'active'
    `;

    const values = [];

    // Search by shop name
    if (search) {
        whereClause += `
            AND (
                s.shop_name LIKE ?
                OR s.city LIKE ?
            )
        `;

        const searchValue = `%${search}%`;

        values.push(searchValue, searchValue);
    }

    // Filter by city
    if (city) {
        whereClause += ` AND s.city = ?`;
        values.push(city);
    }

    // Get total matching shops
    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total ${whereClause}`,
        values
    );

    // Get paginated shops
    const [shops] = await pool.execute(
        `
        SELECT
            s.id AS shop_id,
            s.shop_name,
            s.slug,
            s.description,
            s.phone,
            s.email,
            s.address_line,
            s.city,
            s.state,
            s.postal_code,
            s.latitude,
            s.longitude,
            s.shop_image,
            s.availability_mode,
            s.accepting_orders,
            s.temporary_closed_until,
            s.temporary_close_reason,
            s.preparation_time,
            s.timezone,
            s.created_at
        ${whereClause}
        ORDER BY s.created_at DESC
        LIMIT ? OFFSET ?
        `,
        [...values, Number(limit), Number(offset)]
    );

    return {
        shops,
        pagination: {
            total: Number(countRows[0].total),
            page: Number(page),
            limit: Number(limit),
            totalPages: Math.ceil(
                Number(countRows[0].total) / Number(limit)
            )
        }
    };
};

// ======================================
// GET CUSTOMER SHOP DETAILS
// ======================================
export const getCustomerShopById = async (shopId) => {
    const [rows] = await pool.execute(
        `
        SELECT
            s.id AS shop_id,
            s.shop_name,
            s.slug,
            s.description,
            s.phone,
            s.email,
            s.address_line,
            s.city,
            s.state,
            s.postal_code,
            s.latitude,
            s.longitude,
            s.shop_image,
            s.availability_mode,
            s.accepting_orders,
            s.temporary_closed_until,
            s.temporary_close_reason,
            s.preparation_time,
            s.timezone,
            s.created_at
        FROM shops s
        WHERE s.id = ?
        AND s.status = 'active'
        LIMIT 1
        `,
        [shopId]
    );

    return rows[0] || null;
};
