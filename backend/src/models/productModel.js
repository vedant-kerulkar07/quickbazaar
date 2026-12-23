
import pool from "../config/database.js";

// ======================================
// CREATE PRODUCT
// ======================================
export const createProduct = async (shopOwnerId, productData) => {
    const {
        shop_id,
        category_id,
        product_name,
        slug,
        description,
        price,
        discount_price,
        stock_quantity,
        unit,
        product_image
    } = productData;

    const quantity = Number(stock_quantity ?? 0);

    const [result] = await pool.execute(
        `INSERT INTO products (
            shop_id,
            category_id,
            product_name,
            slug,
            description,
            price,
            discount_price,
            stock_quantity,
            unit,
            product_image,
            status
        )
        SELECT
            s.id,
            c.id,
            ?, ?, ?, ?, ?, ?, ?, ?,
            ?
        FROM shops s
        INNER JOIN categories c
            ON c.id = ?
           AND c.status = 'active'
        WHERE s.id = ?
          AND s.shop_owner_id = ?`,
        [
            product_name,
            slug,
            description || null,
            price,
            discount_price || null,
            quantity,
            unit || "piece",
            product_image || null,
            quantity > 0 ? "active" : "out_of_stock",
            category_id,
            shop_id,
            shopOwnerId
        ]
    );

    if (result.affectedRows === 0) {
        throw new Error("SHOP_OR_CATEGORY_NOT_FOUND");
    }

    return result.insertId;
};

// ======================================
// GET ALL PRODUCTS OF SHOP OWNER
// ======================================
export const getProductsByOwner = async (
    shopOwnerId,
    {
        shop_id = null,
        category_id = null,
        status = null,
        search = null,
        page = 1,
        limit = 10
    } = {}
) => {
    const offset = (page - 1) * limit;

    let conditions = ["s.shop_owner_id = ?"];
    let values = [shopOwnerId];

    if (shop_id) {
        conditions.push("p.shop_id = ?");
        values.push(shop_id);
    }

    if (category_id) {
        conditions.push("p.category_id = ?");
        values.push(category_id);
    }

    if (status) {
        conditions.push("p.status = ?");
        values.push(status);
    }

    if (search) {
        conditions.push(
            "(p.product_name LIKE ? OR p.description LIKE ?)"
        );

        values.push(`%${search}%`, `%${search}%`);
    }

    const whereClause = conditions.join(" AND ");

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM products p
         INNER JOIN shops s ON s.id = p.shop_id
         WHERE ${whereClause}`,
        values
    );

    const [products] = await pool.execute(
        `SELECT
            p.*,
            c.category_name,
            s.shop_name
         FROM products p
         INNER JOIN shops s ON s.id = p.shop_id
         INNER JOIN categories c ON c.id = p.category_id
         WHERE ${whereClause}
         ORDER BY p.created_at DESC
         LIMIT ? OFFSET ?`,
        [...values, limit, offset]
    );

    return {
        products,
        pagination: {
            total: Number(countRows[0].total),
            page,
            limit,
            totalPages: Math.ceil(
                Number(countRows[0].total) / limit
            )
        }
    };
};

// ======================================
// GET SINGLE PRODUCT BY OWNER
// ======================================
export const getProductByOwner = async (
    productId,
    shopOwnerId
) => {
    const [rows] = await pool.execute(
        `SELECT
            p.*,
            c.category_name,
            s.shop_name
         FROM products p
         INNER JOIN shops s ON s.id = p.shop_id
         INNER JOIN categories c ON c.id = p.category_id
         WHERE p.id = ?
           AND s.shop_owner_id = ?
         LIMIT 1`,
        [productId, shopOwnerId]
    );

    return rows[0] || null;
};

// ======================================
// UPDATE PRODUCT
// ======================================
export const updateProduct = async (
    productId,
    shopOwnerId,
    productData
) => {
    const {
        category_id,
        product_name,
        slug,
        description,
        price,
        discount_price,
        stock_quantity,
        unit,
        product_image
    } = productData;

    const quantity = Number(stock_quantity);

    const [result] = await pool.execute(
        `UPDATE products p
         INNER JOIN shops s
            ON s.id = p.shop_id
         INNER JOIN categories c
            ON c.id = ?
           AND c.status = 'active'
         SET
            p.category_id = c.id,
            p.product_name = ?,
            p.slug = ?,
            p.description = ?,
            p.price = ?,
            p.discount_price = ?,
            p.stock_quantity = ?,
            p.unit = ?,
            p.product_image = ?,
            p.status = CASE
                WHEN p.status = 'inactive' THEN 'inactive'
                WHEN ? = 0 THEN 'out_of_stock'
                ELSE 'active'
            END
         WHERE p.id = ?
           AND s.shop_owner_id = ?`,
        [
            category_id,
            product_name,
            slug,
            description || null,
            price,
            discount_price || null,
            quantity,
            unit || "piece",
            product_image || null,
            quantity,
            productId,
            shopOwnerId
        ]
    );

    if (result.affectedRows === 0) {
        const product = await getProductByOwner(
            productId,
            shopOwnerId
        );

        if (!product) {
            throw new Error("PRODUCT_NOT_FOUND");
        }

        throw new Error("CATEGORY_NOT_FOUND");
    }

    return result;
};

// ======================================
// UPDATE PRODUCT STOCK
// ======================================
export const updateProductStock = async (
    productId,
    shopOwnerId,
    stockQuantity
) => {
    const quantity = Number(stockQuantity);

    const [result] = await pool.execute(
        `UPDATE products p
         INNER JOIN shops s ON s.id = p.shop_id
         SET
            p.stock_quantity = ?,
            p.status = CASE
                WHEN p.status = 'inactive' THEN 'inactive'
                WHEN ? = 0 THEN 'out_of_stock'
                ELSE 'active'
            END
         WHERE p.id = ?
           AND s.shop_owner_id = ?`,
        [
            quantity,
            quantity,
            productId,
            shopOwnerId
        ]
    );

    return result;
};

// ======================================
// CHANGE PRODUCT STATUS
// ======================================
export const updateProductStatus = async (
    productId,
    shopOwnerId,
    status
) => {
    const [result] = await pool.execute(
        `UPDATE products p
         INNER JOIN shops s ON s.id = p.shop_id
         SET p.status = ?
         WHERE p.id = ?
           AND s.shop_owner_id = ?
           AND (
                ? = 'inactive'
                OR p.stock_quantity > 0
           )`,
        [
            status,
            productId,
            shopOwnerId,
            status
        ]
    );

    return result;
};

// ======================================
// DELETE PRODUCT
// ======================================
export const deleteProduct = async (
    productId,
    shopOwnerId
) => {
    const [result] = await pool.execute(
        `DELETE p
         FROM products p
         INNER JOIN shops s ON s.id = p.shop_id
         WHERE p.id = ?
           AND s.shop_owner_id = ?`,
        [productId, shopOwnerId]
    );

    return result;
};

// ======================================
// GET LOW STOCK PRODUCTS
// ======================================
export const getLowStockProductsByOwner = async (
    shopOwnerId,
    threshold = 5
) => {
    const [rows] = await pool.execute(
        `SELECT
            p.id AS product_id,
            p.shop_id,
            s.shop_name,
            p.product_name,
            p.stock_quantity,
            p.unit,
            p.status
         FROM products p
         INNER JOIN shops s
            ON s.id = p.shop_id
         WHERE s.shop_owner_id = ?
           AND p.stock_quantity > 0
           AND p.stock_quantity <= ?
           AND p.status != 'inactive'
         ORDER BY p.stock_quantity ASC`,
        [shopOwnerId, threshold]
    );

    return rows;
};

// ======================================
// GET OUT OF STOCK PRODUCTS
// ======================================
export const getOutOfStockProductsByOwner = async (
    shopOwnerId
) => {
    const [rows] = await pool.execute(
        `SELECT
            p.id AS product_id,
            p.shop_id,
            s.shop_name,
            p.product_name,
            p.stock_quantity,
            p.unit,
            p.status
         FROM products p
         INNER JOIN shops s
            ON s.id = p.shop_id
         WHERE s.shop_owner_id = ?
           AND p.stock_quantity = 0
           AND p.status != 'inactive'
         ORDER BY p.product_name ASC`,
        [shopOwnerId]
    );

    return rows;
};

// ======================================
// GET INVENTORY SUMMARY
// ======================================
export const getInventorySummaryByOwner = async (
    shopOwnerId,
    threshold = 5
) => {
    const [rows] = await pool.execute(
        `SELECT
            COUNT(*) AS total_products,

            COALESCE(
                SUM(
                    CASE
                        WHEN p.stock_quantity > 0
                         AND p.status = 'active'
                        THEN 1
                        ELSE 0
                    END
                ),
                0
            ) AS in_stock_products,

            COALESCE(
                SUM(
                    CASE
                        WHEN p.stock_quantity > 0
                         AND p.stock_quantity <= ?
                         AND p.status != 'inactive'
                        THEN 1
                        ELSE 0
                    END
                ),
                0
            ) AS low_stock_products,

            COALESCE(
                SUM(
                    CASE
                        WHEN p.stock_quantity = 0
                         AND p.status != 'inactive'
                        THEN 1
                        ELSE 0
                    END
                ),
                0
            ) AS out_of_stock_products,

            COALESCE(
                SUM(p.stock_quantity),
                0
            ) AS total_stock_quantity

         FROM products p
         INNER JOIN shops s
            ON s.id = p.shop_id
         WHERE s.shop_owner_id = ?`,
        [threshold, shopOwnerId]
    );

    return rows[0];
};

// ======================================
// ADJUST PRODUCT STOCK SAFELY
// ======================================
export const adjustProductStockByOwner = async (
    productId,
    shopOwnerId,
    quantityChange
) => {
    const change = Number(quantityChange);

    const [result] = await pool.execute(
        `UPDATE products p
         INNER JOIN shops s
            ON s.id = p.shop_id
         SET
            p.stock_quantity =
                p.stock_quantity + ?,

            p.status = CASE
                WHEN p.status = 'inactive'
                    THEN 'inactive'

                WHEN p.stock_quantity + ? = 0
                    THEN 'out_of_stock'

                ELSE 'active'
            END

         WHERE p.id = ?
           AND s.shop_owner_id = ?
           AND p.stock_quantity + ? >= 0`,
        [
            change,
            change,
            productId,
            shopOwnerId,
            change
        ]
    );

    return result;
};
