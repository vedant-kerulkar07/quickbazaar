
import pool from "../config/database.js";
import {
    buildShopCoveragePredicate
} from "../utils/shopCoverageSql.js";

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

const buildCoverageWhere = ({
    search,
    city
}) => {
    let whereClause = `
        FROM shops s
        LEFT JOIN shop_delivery_coverage c
            ON c.shop_id = s.id
           AND c.is_active = 1
        WHERE s.status = 'active'
    `;

    const values = [];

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

    if (city) {
        whereClause += " AND s.city = ?";
        values.push(city);
    }

    return { whereClause, values };
};

export const getCustomerShopsWithCoverage = async ({
    search = "",
    city = "",
    page = 1,
    limit = 10,
    postalCode,
    latitude,
    longitude
}) => {
    const offset = (page - 1) * limit;
    const { whereClause, values } = buildCoverageWhere({
        search,
        city
    });
    const coveragePredicate = buildShopCoveragePredicate({
        postalCode,
        latitude,
        longitude
    });
    const hasCoordinates =
        Number.isFinite(latitude) &&
        Number.isFinite(longitude);
    const selectedDistance = hasCoordinates
        ? `CASE
                WHEN c.coverage_mode IN ('radius', 'combined')
                 AND s.latitude BETWEEN -90 AND 90
                 AND s.longitude BETWEEN -180 AND 180
                THEN ROUND(ST_Distance_Sphere(
                    POINT(s.longitude, s.latitude),
                    POINT(?, ?)
                ))
                ELSE NULL
            END`
        : "NULL";
    const selectedCoverage = `CASE
        WHEN ${coveragePredicate.sql} THEN 1
        ELSE 0
    END`;

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total ${whereClause}`,
        values
    );

    const [shops] = await pool.execute(
        `SELECT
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
            s.status AS shop_status,
            s.availability_mode,
            s.accepting_orders,
            s.temporary_closed_until,
            s.temporary_close_reason,
            s.preparation_time,
            s.timezone,
            s.created_at,
            ${selectedCoverage} AS coverage_match,
            ${selectedDistance} AS distance_meters
         ${whereClause}
         ORDER BY s.created_at DESC, s.id DESC
         LIMIT ? OFFSET ?`,
        [
            ...coveragePredicate.values,
            ...(hasCoordinates ? [longitude, latitude] : []),
            ...values,
            Number(limit),
            Number(offset)
        ]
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

export const customerShopDiscoveryRequiresCoordinates = async ({
    search = "",
    city = "",
    postalCode
}) => {
    let whereClause = `
        FROM shops s
        INNER JOIN shop_delivery_coverage c
            ON c.shop_id = s.id
           AND c.is_active = 1
        WHERE s.status = 'active'
          AND s.latitude BETWEEN -90 AND 90
          AND s.longitude BETWEEN -180 AND 180
          AND (
                c.coverage_mode = 'radius'
                OR (
                    c.coverage_mode = 'combined'
                    AND EXISTS (
                        SELECT 1
                        FROM shop_delivery_postal_codes postal_match
                        WHERE postal_match.shop_id = s.id
                          AND postal_match.postal_code = ?
                          AND postal_match.is_active = 1
                    )
                )
          )
    `;
    const values = [postalCode];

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

    if (city) {
        whereClause += " AND s.city = ?";
        values.push(city);
    }

    const [rows] = await pool.execute(
        `SELECT EXISTS (
            SELECT 1
            ${whereClause}
            LIMIT 1
         ) AS requires_coordinates`,
        values
    );

    return Boolean(rows[0]?.requires_coordinates);
};
