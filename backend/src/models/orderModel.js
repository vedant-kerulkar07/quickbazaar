
import pool from "../config/database.js";
import { randomBytes } from "crypto";
import {
    CUSTOMER_PRODUCT_VERIFICATION_SQL
} from "../utils/customerProductVerification.js";

// ======================================
// GENERATE ORDER NUMBER
// ======================================
const generateOrderNumber = (prefix) => {
    const timestamp = Date.now();
    const random = randomBytes(4).toString("hex").toUpperCase();

    return `${prefix}${timestamp}${random}`;
};

// ======================================
// CREATE CUSTOMER ORDER
// ======================================
export const createCustomerOrder = async (
    customerId,
    addressId,
    paymentMethod = "cod",
    notes = null,
    validateShopAvailability
) => {
    if (typeof validateShopAvailability !== "function") {
        throw new Error("SHOP_AVAILABILITY_VALIDATOR_REQUIRED");
    }

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // ======================================
        // LOCK CUSTOMER CART
        // ======================================
        const [cartRows] = await connection.execute(
            `SELECT id
             FROM carts
             WHERE customer_id = ?
             FOR UPDATE`,
            [customerId]
        );

        if (cartRows.length === 0) {
            throw new Error("CART_NOT_FOUND");
        }

        const cartId = cartRows[0].id;

        // ======================================
        // GET AND LOCK DELIVERY ADDRESS
        // ======================================
        const [addressRows] = await connection.execute(
            `SELECT
                id,
                full_name,
                phone,
                address_line,
                landmark,
                city,
                state,
                postal_code,
                latitude,
                longitude
             FROM customer_addresses
             WHERE id = ?
             AND customer_id = ?
             FOR UPDATE`,
            [addressId, customerId]
        );

        if (addressRows.length === 0) {
            throw new Error("ADDRESS_NOT_FOUND");
        }

        const address = addressRows[0];
        if (
            address.latitude === null ||
            address.longitude === null ||
            (typeof address.latitude === "string" && !address.latitude.trim()) ||
            (typeof address.longitude === "string" && !address.longitude.trim()) ||
            !Number.isFinite(Number(address.latitude)) ||
            Number(address.latitude) < -90 ||
            Number(address.latitude) > 90 ||
            !Number.isFinite(Number(address.longitude)) ||
            Number(address.longitude) < -180 ||
            Number(address.longitude) > 180
        ) {
            throw new Error("ADDRESS_LOCATION_MISSING");
        }

        // ======================================
        // GET CART ITEMS AND LOCK PRODUCTS
        // ======================================
        const [cartItems] = await connection.execute(
            `SELECT
                ci.id AS cart_item_id,
                ci.product_id,
                ci.quantity,

                p.shop_id,
                p.product_name,
                p.product_image,
                p.unit,
                p.price,
                p.discount_price,
                p.stock_quantity,
                p.status AS product_status,
                CASE
                    WHEN (${CUSTOMER_PRODUCT_VERIFICATION_SQL})
                    THEN TRUE
                    ELSE FALSE
                END AS is_verification_approved,

                s.shop_name,
                s.status AS shop_status,
                s.accepting_orders AS shop_accepting_orders

             FROM cart_items ci

             INNER JOIN products p
                ON ci.product_id = p.id

             INNER JOIN shops s
                ON p.shop_id = s.id
             LEFT JOIN product_verifications pv
                ON pv.product_id = p.id

             WHERE ci.cart_id = ?

             ORDER BY p.shop_id, p.id

             FOR UPDATE`,
            [cartId]
        );

        if (cartItems.length === 0) {
            throw new Error("CART_EMPTY");
        }

        // ======================================
        // VALIDATE SHOP AVAILABILITY
        // ======================================
        await validateShopAvailability([
            ...new Set(
                cartItems.map((item) => Number(item.shop_id))
            )
        ]);

        // ======================================
        // VALIDATE PRODUCTS AND STOCK
        // ======================================
        let subtotal = 0;

        const shopGroups = new Map();

        for (const item of cartItems) {
            if (!Number(item.is_verification_approved)) {
                throw new Error("PRODUCT_VERIFICATION_REQUIRED");
            }

            if (
                item.product_status !== "active" ||
                item.shop_status !== "active" ||
                !Boolean(item.shop_accepting_orders)
            ) {
                throw new Error("PRODUCT_UNAVAILABLE");
            }

            const orderedQuantity = Number(item.quantity);
            const availableStock = Number(item.stock_quantity);

            if (
                !Number.isSafeInteger(orderedQuantity) ||
                orderedQuantity <= 0 ||
                !Number.isSafeInteger(availableStock) ||
                availableStock < orderedQuantity
            ) {
                throw new Error("INSUFFICIENT_STOCK");
            }

            const originalPrice = Number(item.price);

            const discountPrice =
                item.discount_price !== null
                    ? Number(item.discount_price)
                    : null;

            const unitPrice =
                discountPrice !== null &&
                discountPrice > 0 &&
                discountPrice < originalPrice
                    ? discountPrice
                    : originalPrice;

            const itemSubtotal =
                originalPrice * orderedQuantity;

            const itemTotal =
                unitPrice * orderedQuantity;

            const itemDiscount =
                itemSubtotal - itemTotal;

            item.original_price = originalPrice;
            item.effective_price = unitPrice;
            item.item_subtotal = itemSubtotal;
            item.item_discount = itemDiscount;
            item.item_total = itemTotal;

            subtotal += itemTotal;

            if (!shopGroups.has(item.shop_id)) {
                shopGroups.set(item.shop_id, {
                    shop_id: item.shop_id,
                    shop_name: item.shop_name,
                    items: [],
                    subtotal: 0
                });
            }

            const shopGroup = shopGroups.get(item.shop_id);

            shopGroup.items.push(item);
            shopGroup.subtotal += itemTotal;
        }

        // ======================================
        // CREATE PARENT ORDER
        // ======================================
        const orderNumber = generateOrderNumber("QB");

        const deliveryFee = 0;
        const discountAmount = 0;

        const totalAmount =
            subtotal + deliveryFee - discountAmount;

        const [orderResult] = await connection.execute(
            `INSERT INTO orders (
                customer_id,
                order_number,

                delivery_full_name,
                delivery_phone,
                delivery_address_line,
                delivery_landmark,
                delivery_city,
                delivery_state,
                delivery_postal_code,
                delivery_latitude,
                delivery_longitude,

                subtotal,
                delivery_fee,
                discount_amount,
                total_amount,

                payment_method,
                payment_status,
                order_status,
                notes
            ) VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?, ?, ?, ?, ?
            )`,
            [
                customerId,
                orderNumber,

                address.full_name,
                address.phone,
                address.address_line,
                address.landmark,
                address.city,
                address.state,
                address.postal_code,
                address.latitude,
                address.longitude,

                subtotal,
                deliveryFee,
                discountAmount,
                totalAmount,

                paymentMethod,
                "pending",
                "pending",
                notes
            ]
        );

        const orderId = orderResult.insertId;

        // ======================================
        // CREATE SHOP ORDERS AND ORDER ITEMS
        // ======================================
        const createdShopOrders = [];

        for (const shopGroup of shopGroups.values()) {
            const shopOrderNumber =
                generateOrderNumber("SBO");

            const shopDeliveryFee = 0;
            const shopDiscountAmount = 0;

            const shopTotal =
                shopGroup.subtotal +
                shopDeliveryFee -
                shopDiscountAmount;

            const [shopOrderResult] = await connection.execute(
                `INSERT INTO shop_orders (
                    order_id,
                    shop_id,
                    shop_order_number,

                    order_type,
                    scheduled_slot_id,
                    scheduled_delivery_at,

                    subtotal,
                    delivery_fee,
                    discount_amount,
                    total_amount,

                    order_status,
                    delivery_status,
                    notes
                ) VALUES (
                    ?, ?, ?,
                    'instant', NULL, NULL,
                    ?, ?, ?, ?,
                    'pending', 'pending', ?
                )`,
                [
                    orderId,
                    shopGroup.shop_id,
                    shopOrderNumber,

                    shopGroup.subtotal,
                    shopDeliveryFee,
                    shopDiscountAmount,
                    shopTotal,

                    notes
                ]
            );

            const shopOrderId = shopOrderResult.insertId;

            // ======================================
            // CREATE ORDER ITEMS AND REDUCE STOCK
            // ======================================
            for (const item of shopGroup.items) {
                await connection.execute(
                    `INSERT INTO shop_order_items (
                        shop_order_id,
                        product_id,

                        product_name,
                        product_image,
                        unit,

                        quantity,

                        unit_price,
                        discount_price,

                        item_subtotal,
                        item_discount,
                        item_total
                    ) VALUES (
                        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
                    )`,
                    [
                        shopOrderId,
                        item.product_id,

                        item.product_name,
                        item.product_image,
                        item.unit,

                        item.quantity,

                        item.original_price,
                        item.discount_price,

                        item.item_subtotal,
                        item.item_discount,
                        item.item_total
                    ]
                );

                // ======================================
                // REDUCE PRODUCT STOCK
                // Check original stock before deduction.
                // ======================================
                const [stockUpdate] = await connection.execute(
                    `UPDATE products
                     SET
                        status = CASE
                            WHEN stock_quantity = ?
                            THEN 'out_of_stock'
                            ELSE status
                        END,
                        stock_quantity = stock_quantity - ?
                     WHERE id = ?
                     AND stock_quantity >= ?`,
                    [
                        item.quantity,
                        item.quantity,
                        item.product_id,
                        item.quantity
                    ]
                );

                if (stockUpdate.affectedRows !== 1) {
                    throw new Error("INSUFFICIENT_STOCK");
                }
            }

            createdShopOrders.push({
                shop_order_id: shopOrderId,
                shop_id: shopGroup.shop_id,
                shop_name: shopGroup.shop_name,
                shop_order_number: shopOrderNumber,
                subtotal: shopGroup.subtotal,
                total_amount: shopTotal
            });
        }

        // ======================================
        // CLEAR CUSTOMER CART
        // ======================================
        await connection.execute(
            `DELETE FROM cart_items
             WHERE cart_id = ?`,
            [cartId]
        );

        // ======================================
        // COMMIT TRANSACTION
        // ======================================
        await connection.commit();

        return {
            order_id: orderId,
            order_number: orderNumber,
            customer_id: customerId,
            subtotal,
            delivery_fee: deliveryFee,
            discount_amount: discountAmount,
            total_amount: totalAmount,
            payment_method: paymentMethod,
            payment_status: "pending",
            order_status: "pending",
            shop_orders: createdShopOrders
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};
