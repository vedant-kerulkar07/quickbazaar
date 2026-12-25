
import pool from "../config/database.js";
import {
    CUSTOMER_PRODUCT_VERIFICATION_SQL
} from "../utils/customerProductVerification.js";

// ======================================
// GET CUSTOMER PRODUCTS
// ======================================
export const getCustomerProducts = async ({
    shopId = null,
    search = "",
    categoryId = null,
    minPrice = null,
    maxPrice = null,
    sort = "newest",
    page = 1,
    limit = 10
}) => {
    const offset = (page - 1) * limit;

    let conditions = [
        "p.status = 'active'",
        "p.stock_quantity > 0",
        "s.status = 'active'",
        "c.status = 'active'"
    ];

    const values = [];

    // Filter by shop
    if (shopId) {
        conditions.push("p.shop_id = ?");
        values.push(shopId);
    }

    // Search products
    if (search) {
        conditions.push(
            "(p.product_name LIKE ? OR p.description LIKE ?)"
        );

        const searchValue = `%${search}%`;

        values.push(searchValue, searchValue);
    }

    // Filter by category
    if (categoryId) {
        conditions.push("p.category_id = ?");
        values.push(categoryId);
    }

    // Minimum price
    if (minPrice !== null) {
        conditions.push(
            "COALESCE(p.discount_price, p.price) >= ?"
        );

        values.push(minPrice);
    }

    // Maximum price
    if (maxPrice !== null) {
        conditions.push(
            "COALESCE(p.discount_price, p.price) <= ?"
        );

        values.push(maxPrice);
    }

    const whereClause = conditions.join(" AND ");

    // Allowed sorting options
    const sortOptions = {
        newest: "p.created_at DESC",
        oldest: "p.created_at ASC",
        price_low: "COALESCE(p.discount_price, p.price) ASC",
        price_high: "COALESCE(p.discount_price, p.price) DESC",
        name_asc: "p.product_name ASC",
        name_desc: "p.product_name DESC"
    };

    const orderBy = sortOptions[sort] || sortOptions.newest;

    // Count products
    const [countRows] = await pool.execute(
        `
        SELECT COUNT(*) AS total
        FROM products p
        INNER JOIN shops s ON s.id = p.shop_id
        INNER JOIN categories c ON c.id = p.category_id
        INNER JOIN product_verifications pv
            ON pv.product_id = p.id
           AND ${CUSTOMER_PRODUCT_VERIFICATION_SQL}
        WHERE ${whereClause}
        `,
        values
    );

    // Fetch products
    const [products] = await pool.execute(
        `
        SELECT
            p.id AS product_id,
            p.shop_id,
            s.shop_name,
            s.slug AS shop_slug,
            p.category_id,
            c.category_name,
            p.product_name,
            p.slug,
            p.description,
            p.price,
            p.discount_price,
            COALESCE(p.discount_price, p.price) AS selling_price,
            p.stock_quantity,
            p.unit,
            p.product_image,
            p.created_at
        FROM products p
        INNER JOIN shops s ON s.id = p.shop_id
        INNER JOIN categories c ON c.id = p.category_id
        INNER JOIN product_verifications pv
            ON pv.product_id = p.id
           AND ${CUSTOMER_PRODUCT_VERIFICATION_SQL}
        WHERE ${whereClause}
        ORDER BY ${orderBy}
        LIMIT ? OFFSET ?
        `,
        [...values, Number(limit), Number(offset)]
    );

    return {
        products,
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
// GET CUSTOMER PRODUCT DETAILS
// ======================================
export const getCustomerProductById = async (productId) => {
    const [rows] = await pool.execute(
        `
        SELECT
            p.id AS product_id,
            p.shop_id,
            s.shop_name,
            s.slug AS shop_slug,
            s.city,
            s.state,
            p.category_id,
            c.category_name,
            p.product_name,
            p.slug,
            p.description,
            p.price,
            p.discount_price,
            COALESCE(p.discount_price, p.price) AS selling_price,
            p.stock_quantity,
            p.unit,
            p.product_image,
            p.created_at
        FROM products p
        INNER JOIN shops s ON s.id = p.shop_id
        INNER JOIN categories c ON c.id = p.category_id
        INNER JOIN product_verifications pv
            ON pv.product_id = p.id
           AND ${CUSTOMER_PRODUCT_VERIFICATION_SQL}
        WHERE p.id = ?
          AND p.status = 'active'
          AND p.stock_quantity > 0
          AND s.status = 'active'
          AND c.status = 'active'
        LIMIT 1
        `,
        [productId]
    );

    if (!rows[0]) {
        return null;
    }

    // Fetch additional product images
    const [images] = await pool.execute(
        `
        SELECT
            id,
            image_url,
            is_primary,
            sort_order
        FROM product_images
        WHERE product_id = ?
        ORDER BY is_primary DESC, sort_order ASC
        `,
        [productId]
    );

    return {
        ...rows[0],
        images
    };
};
