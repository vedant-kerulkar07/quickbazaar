import pool from "../config/database.js";

// ======================================
// GET ALL SHOPS (ADMIN)
// ======================================
export const getAllShops = async ({
    search = "",
    status = "",
    page = 1,
    limit = 10
}) => {
    const offset = (page - 1) * limit;

    let whereClause = " WHERE 1 = 1";
    const values = [];

    if (search) {
        whereClause += `
            AND (
                s.shop_name LIKE ?
                OR s.city LIKE ?
                OR s.email LIKE ?
                OR s.phone LIKE ?
            )
        `;

        const searchValue = `%${search}%`;

        values.push(
            searchValue,
            searchValue,
            searchValue,
            searchValue
        );
    }

    if (status) {
        whereClause += " AND s.status = ?";
        values.push(status);
    }

    const [rows] = await pool.execute(
        `
        SELECT
            COUNT(*) AS total
        FROM shops s
        ${whereClause}
        `,
        values
    );

    const [shops] = await pool.execute(
        `
        SELECT
            s.id AS shop_id,
            s.shop_owner_id,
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
            s.status,
            s.availability_mode,
            s.accepting_orders,
            s.temporary_closed_until,
            s.temporary_close_reason,
            s.preparation_time,
            s.timezone,
            s.created_at,
            s.updated_at
        FROM shops s
        ${whereClause}
        ORDER BY s.created_at DESC
        LIMIT ? OFFSET ?
        `,
        [...values, Number(limit), Number(offset)]
    );

    return shops;
};

// ======================================
// GET SHOP BY ID (ADMIN)
// ======================================
export const getShopById = async (shopId) => {
    const [rows] = await pool.execute(
        `
        SELECT
            s.id AS shop_id,
            s.shop_owner_id,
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
            s.status,
            s.availability_mode,
            s.accepting_orders,
            s.temporary_closed_until,
            s.temporary_close_reason,
            s.preparation_time,
            s.timezone,
            s.created_at,
            s.updated_at
        FROM shops s
        WHERE s.id = ?
        LIMIT 1
        `,
        [shopId]
    );

    return rows[0] || null;
};

// ======================================
// UPDATE SHOP STATUS (ADMIN)
// ======================================
export const updateShopStatus = async (shopId, status) => {
    const [result] = await pool.execute(
        `
        UPDATE shops
        SET status = ?
        WHERE id = ?
        `,
        [status, shopId]
    );

    return result;
};