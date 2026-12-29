
import {
    createCustomerOrder
} from "../models/orderModel.js";

import {
    getBulkShopAvailability
} from "./shopAvailabilityService.js";

// ======================================
// CREATE SERVICE ERROR
// ======================================
const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;

    return error;
};

// ======================================
// VALIDATE POSITIVE INTEGER
// ======================================
const isPositiveInteger = (value) => {
    return (
        Number.isInteger(Number(value)) &&
        Number(value) > 0
    );
};

// ======================================
// HANDLE ORDER MODEL ERRORS
// ======================================
const handleOrderModelError = (error) => {
    const errorMessages = {
        CART_NOT_FOUND: {
            message: "Customer cart not found",
            statusCode: 404
        },

        ADDRESS_NOT_FOUND: {
            message: "Delivery address not found or does not belong to this customer.",
            statusCode: 404
        },

        ADDRESS_INVALID: {
            message: "Complete the delivery address before placing this order.",
            statusCode: 400
        },

        ADDRESS_LOCATION_MISSING: {
            message: "Confirm a valid location for your delivery address before placing this order",
            statusCode: 409
        },

        CART_EMPTY: {
            message: "Your cart is empty",
            statusCode: 400
        },

        PRODUCT_UNAVAILABLE: {
            message: "One or more products are unavailable",
            statusCode: 400
        },

        SHOP_INACTIVE: {
            message: "One or more shops are inactive.",
            statusCode: 409
        },

        SHOP_CLOSED: {
            message: "One or more shops are currently closed.",
            statusCode: 409
        },

        SHOP_NOT_ACCEPTING_ORDERS: {
            message: "One or more shops are temporarily not accepting orders.",
            statusCode: 409
        },

        SHOP_COVERAGE_UNCONFIGURED: {
            message: "One or more shops are not configured to deliver to this address.",
            statusCode: 409
        },

        SHOP_COVERAGE_INACTIVE: {
            message: "Delivery coverage for one or more shops is inactive.",
            statusCode: 409
        },

        SHOP_COVERAGE_LOCATION_MISSING: {
            message: "Delivery coverage cannot be verified for this address.",
            statusCode: 409
        },

        SHOP_NOT_SERVICEABLE: {
            message: "One or more shops cannot deliver to this address.",
            statusCode: 409
        },

        PRODUCT_VERIFICATION_REQUIRED: {
            message: "One or more products are not currently approved for purchase",
            statusCode: 409
        },

        INSUFFICIENT_STOCK: {
            message: "Insufficient stock for one or more products",
            statusCode: 409
        },

        INVALID_ORDER_QUANTITY: {
            message: "One or more cart quantities are invalid.",
            statusCode: 409
        },

        SHOP_NOT_INSTANTLY_AVAILABLE: {
            message: "One or more shops are not currently accepting instant orders",
            statusCode: 409
        }
    };

    const mappedError = errorMessages[error.message];

    if (mappedError) {
        throw createError(
            mappedError.message,
            mappedError.statusCode
        );
    }

    throw error;
};

// ======================================
// CREATE CUSTOMER ORDER SERVICE
// ======================================
export const createCustomerOrderService = async (
    customerId,
    orderData
) => {
    const {
        address_id,
        payment_method = "cod",
        notes = null
    } = orderData;

    // ======================================
    // VALIDATE CUSTOMER ID
    // ======================================
    if (!isPositiveInteger(customerId)) {
        throw createError("Invalid customer ID");
    }

    // ======================================
    // VALIDATE ADDRESS ID
    // ======================================
    if (!isPositiveInteger(address_id)) {
        throw createError("Valid address ID is required");
    }

    // ======================================
    // VALIDATE PAYMENT METHOD
    // ======================================
    const allowedPaymentMethods = [
        "cod",
        "online"
    ];

    if (!allowedPaymentMethods.includes(payment_method)) {
        throw createError("Invalid payment method");
    }

    // ======================================
    // VALIDATE ORDER NOTES
    // ======================================
    if (
        notes !== null &&
        (
            typeof notes !== "string" ||
            notes.trim().length > 1000
        )
    ) {
        throw createError(
            "Order notes must be a string with a maximum of 1000 characters"
        );
    }

    // ======================================
    // CREATE CUSTOMER ORDER
    // ======================================
    try {
        const order = await createCustomerOrder(
            customerId,
            Number(address_id),
            payment_method,
            notes ? notes.trim() : null,

            // ======================================
            // VALIDATE SHOP AVAILABILITY
            // ======================================
            async (_shopIds, shopRows, connection) => {
                const availabilityByShopId =
                    await getBulkShopAvailability(shopRows, {
                        executor: connection,
                        lockRows: true
                    });

                for (const shop of shopRows) {
                    if (shop.status !== "active") {
                        throw new Error("SHOP_INACTIVE");
                    }
                    const availability = availabilityByShopId.get(
                        Number(shop.id)
                    );
                    if (!availability?.is_open) {
                        throw new Error("SHOP_CLOSED");
                    }
                    if (!availability.accepting_orders) {
                        throw new Error("SHOP_NOT_ACCEPTING_ORDERS");
                    }
                    if (!availability.can_order_instantly) {
                        throw new Error("SHOP_NOT_INSTANTLY_AVAILABLE");
                    }
                }
            }
        );

        return order;

    } catch (error) {
        handleOrderModelError(error);
    }
};
