
import pool from "../config/database.js";
import {
    CUSTOMER_PRODUCT_VERIFICATION_SQL
} from "../utils/customerProductVerification.js";
import { isDiscoveryCoverageEnabled } from "../config/featureFlags.js";
import {
    lockAndValidateShopCoverage,
    lockOwnedDeliveryAddress
} from "../utils/orderCoverage.js";

const createMissingCartError = (code = "CART_NOT_FOUND") =>
    new Error(code);

const lockCustomerCart = async (
    connection,
    customerId,
    { create = false, missingCode = "CART_NOT_FOUND" } = {}
) => {
    if (create) {
        await connection.execute(
            `INSERT IGNORE INTO carts (customer_id) VALUES (?)`,
            [customerId]
        );
    }

    const [cartRows] = await connection.execute(
        `SELECT id
         FROM carts
         WHERE customer_id = ?
         FOR UPDATE`,
        [customerId]
    );

    if (!cartRows.length) {
        if (missingCode === "IGNORE") {
            return null;
        }
        throw createMissingCartError(missingCode);
    }

    return cartRows[0].id;
};

const lockActiveShop = async (connection, shopId) => {
    const [shops] = await connection.execute(
        `SELECT
            id,
            status,
            latitude,
            longitude
         FROM shops
         WHERE id = ?
         FOR UPDATE`,
        [shopId]
    );
    const shop = shops[0];
    if (!shop) {
        throw new Error("PRODUCT_UNAVAILABLE");
    }
    if (shop.status !== "active") {
        throw new Error("PRODUCT_UNAVAILABLE");
    }
    return shop;
};

const lockOptionalCartAddress = async (
    connection,
    customerId,
    addressId
) => {
    if (addressId === undefined || addressId === null || addressId === "") {
        return null;
    }

    const { address, coordinates } = await lockOwnedDeliveryAddress(
        connection,
        customerId,
        addressId
    );
    return { address, coordinates };
};

const validateCartCoverage = async (
    connection,
    shop,
    selectedAddress
) => {
    if (!isDiscoveryCoverageEnabled() || !selectedAddress) {
        return;
    }

    await lockAndValidateShopCoverage(
        connection,
        shop,
        selectedAddress.address,
        selectedAddress.coordinates
    );
};

// ======================================
// GET OR CREATE CUSTOMER CART
// ======================================
export const getOrCreateCart = async (customerId) => {
    await pool.execute(
        `
        INSERT IGNORE INTO carts (customer_id)
        VALUES (?)
        `,
        [customerId]
    );

    const [rows] = await pool.execute(
        `
        SELECT id, customer_id, created_at, updated_at
        FROM carts
        WHERE customer_id = ?
        LIMIT 1
        `,
        [customerId]
    );

    return rows[0];
};

// ======================================
// GET CUSTOMER CART ITEMS
// ======================================
export const getCartItems = async (customerId) => {
    const [rows] = await pool.execute(
        `
        SELECT
            ci.id AS cart_item_id,
            ci.cart_id,
            ci.product_id,
            ci.quantity,

            p.product_name,
            p.slug,
            p.description,
            p.price,
            p.discount_price,
            p.stock_quantity,
            p.unit,
            p.product_image,
            p.status AS product_status,
            CASE
                WHEN p.status = 'active'
                 AND p.stock_quantity > 0
                 AND s.status = 'active'
                 AND (${CUSTOMER_PRODUCT_VERIFICATION_SQL})
                THEN TRUE
                ELSE FALSE
            END AS is_available,
            CASE
                WHEN p.status = 'active'
                 AND p.stock_quantity > 0
                 AND s.status = 'active'
                 AND (${CUSTOMER_PRODUCT_VERIFICATION_SQL})
                THEN NULL
                ELSE 'This product is currently unavailable for purchase.'
            END AS availability_message,

            s.id AS shop_id,
            s.shop_name,
            s.status AS shop_status,

            COALESCE(p.discount_price, p.price) AS unit_price,

            (
                ci.quantity * COALESCE(p.discount_price, p.price)
            ) AS item_total

        FROM cart_items ci

        INNER JOIN carts c
            ON ci.cart_id = c.id

        INNER JOIN products p
            ON ci.product_id = p.id

        INNER JOIN shops s
            ON p.shop_id = s.id
        LEFT JOIN product_verifications pv
            ON pv.product_id = p.id

        WHERE c.customer_id = ?

        ORDER BY ci.created_at DESC
        `,
        [customerId]
    );

    return rows;
};

// ======================================
// ADD PRODUCT TO CART
// ======================================
export const addProductToCart = async (
    customerId,
    productId,
    quantity,
    addressId
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const cartId = await lockCustomerCart(
            connection,
            customerId,
            { create: true }
        );
        const selectedAddress = await lockOptionalCartAddress(
            connection,
            customerId,
            addressId
        );
        const [lockedProductRows] = await connection.execute(
            `SELECT id, shop_id
             FROM products
             WHERE id = ?
             FOR UPDATE`,
            [productId]
        );
        if (!lockedProductRows.length) {
            throw new Error("PRODUCT_NOT_FOUND");
        }
        const shop = await lockActiveShop(
            connection,
            lockedProductRows[0].shop_id
        );
        await validateCartCoverage(
            connection,
            shop,
            selectedAddress
        );

        const [productRows] = await connection.execute(
            `
            SELECT
                p.id,
                p.price,
                p.discount_price,
                p.stock_quantity,
                p.status,
                p.shop_id,
                s.status AS shop_status,
                CASE
                    WHEN (${CUSTOMER_PRODUCT_VERIFICATION_SQL})
                    THEN TRUE
                    ELSE FALSE
                END AS is_verification_approved

            FROM products p
            INNER JOIN shops s
                ON p.shop_id = s.id
            LEFT JOIN product_verifications pv
                ON pv.product_id = p.id

            WHERE p.id = ?
            FOR UPDATE
            `,
            [productId]
        );

        if (!productRows.length) {
            throw new Error("PRODUCT_NOT_FOUND");
        }

        const product = productRows[0];

        if (Number(product.shop_id) !== Number(shop.id)) {
            throw new Error("PRODUCT_UNAVAILABLE");
        }

        if (!Number(product.is_verification_approved)) {
            throw new Error("PRODUCT_VERIFICATION_REQUIRED");
        }

        if (
            product.status !== "active" ||
            product.shop_status !== "active"
        ) {
            throw new Error("PRODUCT_UNAVAILABLE");
        }

        if (product.stock_quantity <= 0) {
            throw new Error("OUT_OF_STOCK");
        }

        // Get existing cart item
        const [existingItems] = await connection.execute(
            `
            SELECT id, quantity
            FROM cart_items
            WHERE cart_id = ?
            AND product_id = ?
            FOR UPDATE
            `,
            [cartId, productId]
        );

        const existingQuantity = existingItems.length
            ? Number(existingItems[0].quantity)
            : 0;

        const newQuantity = existingQuantity + Number(quantity);

        // Prevent quantity exceeding available stock
        if (newQuantity > Number(product.stock_quantity)) {
            throw new Error("INSUFFICIENT_STOCK");
        }

        if (existingItems.length) {
            // Update existing product quantity
            await connection.execute(
                `
                UPDATE cart_items
                SET quantity = ?
                WHERE id = ?
                `,
                [newQuantity, existingItems[0].id]
            );
        } else {
            // Insert new cart item
            await connection.execute(
                `
                INSERT INTO cart_items (
                    cart_id,
                    product_id,
                    quantity
                )
                VALUES (?, ?, ?)
                `,
                [cartId, productId, quantity]
            );
        }

        await connection.commit();

        return {
            cartId,
            productId,
            quantity: newQuantity
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};

// ======================================
// UPDATE CART ITEM QUANTITY
// ======================================
export const updateCartItemQuantity = async (
    customerId,
    cartItemId,
    quantity,
    addressId
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const cartId = await lockCustomerCart(
            connection,
            customerId,
            { missingCode: "CART_ITEM_NOT_FOUND" }
        );
        const selectedAddress = await lockOptionalCartAddress(
            connection,
            customerId,
            addressId
        );
        const [itemIdentityRows] = await connection.execute(
            `SELECT ci.product_id
             FROM cart_items ci
             WHERE ci.id = ?
               AND ci.cart_id = ?
             LIMIT 1
             FOR UPDATE`,
            [cartItemId, cartId]
        );
        if (!itemIdentityRows.length) {
            throw new Error("CART_ITEM_NOT_FOUND");
        }
        const [lockedProductRows] = await connection.execute(
            `SELECT id, shop_id
             FROM products
             WHERE id = ?
             FOR UPDATE`,
            [itemIdentityRows[0].product_id]
        );
        if (!lockedProductRows.length) {
            throw new Error("PRODUCT_UNAVAILABLE");
        }
        const shop = await lockActiveShop(
            connection,
            lockedProductRows[0].shop_id
        );
        await validateCartCoverage(
            connection,
            shop,
            selectedAddress
        );

        const [rows] = await connection.execute(
            `
            SELECT
                ci.id,
                ci.quantity,
                ci.cart_id,
                p.shop_id,
                p.stock_quantity,
                p.status AS product_status,
                s.status AS shop_status,
                CASE
                    WHEN (${CUSTOMER_PRODUCT_VERIFICATION_SQL})
                    THEN TRUE
                    ELSE FALSE
                END AS is_verification_approved

            FROM cart_items ci

            INNER JOIN carts c
                ON ci.cart_id = c.id

            INNER JOIN products p
                ON ci.product_id = p.id

            INNER JOIN shops s
                ON p.shop_id = s.id
            LEFT JOIN product_verifications pv
                ON pv.product_id = p.id

            WHERE ci.id = ?
            AND c.customer_id = ?
            FOR UPDATE
            `,
            [cartItemId, customerId]
        );

        if (!rows.length) {
            throw new Error("CART_ITEM_NOT_FOUND");
        }

        const item = rows[0];
        if (
            Number(item.cart_id) !== Number(cartId) ||
            Number(item.shop_id) !== Number(shop.id)
        ) {
            throw new Error("CART_ITEM_NOT_FOUND");
        }

        if (!Number(item.is_verification_approved)) {
            throw new Error("PRODUCT_VERIFICATION_REQUIRED");
        }

        if (
            item.product_status !== "active" ||
            item.shop_status !== "active"
        ) {
            throw new Error("PRODUCT_UNAVAILABLE");
        }

        if (quantity > Number(item.stock_quantity)) {
            throw new Error("INSUFFICIENT_STOCK");
        }

        await connection.execute(
            `
            UPDATE cart_items
            SET quantity = ?
            WHERE id = ?
            `,
            [quantity, cartItemId]
        );

        await connection.commit();

        return {
            cartItemId,
            quantity
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};

// ======================================
// REMOVE CART ITEM
// ======================================
export const removeCartItem = async (
    customerId,
    cartItemId
) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const cartId = await lockCustomerCart(
            connection,
            customerId,
            { missingCode: "CART_ITEM_NOT_FOUND" }
        );
        const [result] = await connection.execute(
            `DELETE FROM cart_items
             WHERE id = ?
               AND cart_id = ?`,
            [cartItemId, cartId]
        );
        if (result.affectedRows === 0) {
            throw new Error("CART_ITEM_NOT_FOUND");
        }
        await connection.commit();
        return true;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

// ======================================
// CLEAR CUSTOMER CART
// ======================================
export const clearCustomerCart = async (customerId) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const cartId = await lockCustomerCart(
            connection,
            customerId,
            { missingCode: "IGNORE" }
        );
        if (cartId === null) {
            await connection.commit();
            return { deletedItems: 0 };
        }

        const [result] = await connection.execute(
            `DELETE FROM cart_items WHERE cart_id = ?`,
            [cartId]
        );
        await connection.commit();
        return { deletedItems: result.affectedRows };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};
