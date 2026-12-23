
import pool from "../config/database.js";

// ======================================
// GET ALL ACTIVE CUSTOMER CATEGORIES
// ======================================
export const getCustomerCategories = async ({
    search = "",
    page = 1,
    limit = 10
}) => {
    const offset = (page - 1) * limit;

    let whereClause = `
        WHERE status = 'active'
    `;

    const params = [];

    // Search category name
    if (search) {
        whereClause += `
            AND category_name LIKE ?
        `;

        params.push(`%${search}%`);
    }

    // Get total category count
    const [countRows] = await pool.execute(
        `
        SELECT COUNT(*) AS total
        FROM categories
        ${whereClause}
        `,
        params
    );

    // Get categories
    const [categories] = await pool.execute(
        `
        SELECT
            id,
            category_name,
            slug,
            description,
            image,
            created_at
        FROM categories
        ${whereClause}
        ORDER BY category_name ASC
        LIMIT ? OFFSET ?
        `,
        [...params, Number(limit), Number(offset)]
    );

    return {
        categories,
        pagination: {
            total: countRows[0].total,
            page: Number(page),
            limit: Number(limit),
            totalPages: Math.ceil(countRows[0].total / limit)
        }
    };
};

// ======================================
// GET CUSTOMER CATEGORY DETAILS
// ======================================
export const getCustomerCategoryById = async (categoryId) => {
    const [rows] = await pool.execute(
        `
        SELECT
            id,
            category_name,
            slug,
            description,
            image,
            created_at
        FROM categories
        WHERE id = ?
        AND status = 'active'
        LIMIT 1
        `,
        [categoryId]
    );

    return rows[0] || null;
};

// ======================================
// GET CUSTOMER CATEGORY BY SLUG
// ======================================
export const getCustomerCategoryBySlug = async (slug) => {
    const [rows] = await pool.execute(
        `
        SELECT
            id,
            category_name,
            slug,
            description,
            image,
            created_at
        FROM categories
        WHERE slug = ?
        AND status = 'active'
        LIMIT 1
        `,
        [slug]
    );

    return rows[0] || null;
};
