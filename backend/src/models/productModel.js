
import pool from "../config/database.js";
import {
    initializeProductVerification,
    resetProductVerificationForRevision
} from "./aiProductVerificationModel.js";
import {
    createProductRevisionHash
} from "../utils/productRevision.js";

const decodeOwnerProductVerificationJson = (value) => {
    if (value === null || value === undefined || typeof value !== "string") {
        return value ?? null;
    }
    return JSON.parse(value);
};

const mapOwnerVerificationFeedback = (product) => {
    const suggestions = decodeOwnerProductVerificationJson(
        product.verification_suggestions
    );
    const correctionInstructions =
        product.verification_status === "CORRECTION_REQUESTED" &&
        Array.isArray(suggestions?.correction_instructions)
        ? suggestions.correction_instructions
            .filter((correction) =>
                correction &&
                typeof correction.field === "string" &&
                typeof correction.instruction === "string"
            )
            .map(({ field, instruction }) => ({ field, instruction }))
        : [];
    const corrections = correctionInstructions.length
        ? correctionInstructions
        : product.verification_status === "CORRECTION_REQUESTED" &&
            typeof product.verification_instructions === "string" &&
            product.verification_instructions.trim()
            ? [{
                field: "Product details",
                instruction: product.verification_instructions
            }]
            : [];

    return {
        ...product,
        verification_reasons: decodeOwnerProductVerificationJson(
            product.verification_reasons
        ),
        verification_warnings: decodeOwnerProductVerificationJson(
            product.verification_warnings
        ),
        verification_suggestions: suggestions
            ? {
                name_suggestion: suggestions.name_suggestion,
                description_suggestion: suggestions.description_suggestion,
                suggested_category_id: suggestions.suggested_category_id
            }
            : null,
        verification_corrections: corrections,
        marketplace_eligible:
            product.marketplace_eligible === true ||
            product.marketplace_eligible === 1 ||
            product.marketplace_eligible === "1"
    };
};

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

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [result] = await connection.execute(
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

        const verification = await initializeProductVerification(
            connection,
            result.insertId,
            shop_id,
            shopOwnerId,
            {
                product_name,
                slug,
                description: description || null,
                category_id,
                price,
                discount_price: discount_price || null,
                stock_quantity: quantity,
                unit: unit || "piece",
                product_image: product_image || null
            }
        );
        await connection.execute(
            `UPDATE products
             SET verification_revision_number = ?,
                 verification_revision_hash = ?
             WHERE id = ?`,
            [
                verification.revisionNumber,
                verification.revisionHash,
                result.insertId
            ]
        );

        await connection.commit();
        return result.insertId;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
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
            s.shop_name,
            pv.verification_status,
            pv.updated_at AS verification_updated_at,
            pv.reasons_json AS verification_reasons,
            pv.warnings_json AS verification_warnings,
            pv.suggestions_json AS verification_suggestions,
            CASE
                WHEN pv.verification_status IN ('CORRECTION_REQUESTED', 'ADMIN_REJECTED')
                THEN pv.admin_note
                ELSE NULL
            END AS verification_instructions,
            CASE
                WHEN pv.verification_status IN ('AUTO_APPROVED', 'ADMIN_APPROVED')
                 AND p.verification_revision_number = pv.revision_number
                 AND p.verification_revision_hash = pv.revision_hash
                THEN TRUE
                ELSE FALSE
            END AS marketplace_eligible
         FROM products p
         INNER JOIN shops s ON s.id = p.shop_id
         INNER JOIN categories c ON c.id = p.category_id
         LEFT JOIN product_verifications pv ON pv.product_id = p.id
         WHERE ${whereClause}
         ORDER BY p.created_at DESC
         LIMIT ? OFFSET ?`,
        [...values, limit, offset]
    );

    return {
        products: products.map(mapOwnerVerificationFeedback),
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
            s.shop_name,
            pv.verification_status,
            pv.updated_at AS verification_updated_at,
            pv.reasons_json AS verification_reasons,
            pv.warnings_json AS verification_warnings,
            pv.suggestions_json AS verification_suggestions,
            CASE
                WHEN pv.verification_status IN ('CORRECTION_REQUESTED', 'ADMIN_REJECTED')
                THEN pv.admin_note
                ELSE NULL
            END AS verification_instructions,
            CASE
                WHEN pv.verification_status IN ('AUTO_APPROVED', 'ADMIN_APPROVED')
                 AND p.verification_revision_number = pv.revision_number
                 AND p.verification_revision_hash = pv.revision_hash
                THEN TRUE
                ELSE FALSE
            END AS marketplace_eligible
         FROM products p
         INNER JOIN shops s ON s.id = p.shop_id
         INNER JOIN categories c ON c.id = p.category_id
         LEFT JOIN product_verifications pv ON pv.product_id = p.id
         WHERE p.id = ?
           AND s.shop_owner_id = ?
         LIMIT 1`,
        [productId, shopOwnerId]
    );

    return rows[0] ? mapOwnerVerificationFeedback(rows[0]) : null;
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
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [existingRows] = await connection.execute(
            `SELECT p.*
             FROM products p
             INNER JOIN shops s ON s.id = p.shop_id
             WHERE p.id = ?
               AND s.shop_owner_id = ?
             FOR UPDATE`,
            [productId, shopOwnerId]
        );

        if (!existingRows.length) {
            throw new Error("PRODUCT_NOT_FOUND");
        }

        const existingProduct = existingRows[0];
        const existingImportantHash = createProductRevisionHash(existingProduct);
        const nextImportantProduct = {
            category_id,
            product_name,
            slug,
            description: description || null,
            price,
            discount_price: discount_price || null,
            unit: unit || "piece",
            product_image: product_image || null
        };
        const nextImportantHash = createProductRevisionHash(nextImportantProduct);

        const [categoryRows] = await connection.execute(
            `SELECT id
             FROM categories
             WHERE id = ?
               AND status = 'active'
             LIMIT 1`,
            [category_id]
        );
        if (!categoryRows.length) {
            throw new Error("CATEGORY_NOT_FOUND");
        }

        const [result] = await connection.execute(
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

        if (existingImportantHash !== nextImportantHash) {
            const verification = await resetProductVerificationForRevision(
                connection,
                productId,
                existingProduct.shop_id,
                shopOwnerId,
                nextImportantProduct
            );
            await connection.execute(
                `UPDATE products
                 SET verification_revision_number = ?,
                     verification_revision_hash = ?
                 WHERE id = ?`,
                [
                    verification.revisionNumber,
                    verification.revisionHash,
                    productId
                ]
            );
        }

        await connection.commit();
        return result;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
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
