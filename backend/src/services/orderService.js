
import {
    createCustomerOrder
} from "../models/orderModel.js";
import { getShopAvailability } from "./shopAvailabilityService.js";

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
            message: "Delivery address not found",
            statusCode: 404
        },

        CART_EMPTY: {
            message: "Your cart is empty",
            statusCode: 400
        },

        PRODUCT_UNAVAILABLE: {
            message: "One or more products are unavailable",
            statusCode: 400
        },

        INSUFFICIENT_STOCK: {
            message: "Insufficient stock for one or more products",
            statusCode: 400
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
    // CREATE ORDER
    // ======================================
    try {
        const order = await createCustomerOrder(
            customerId,
            Number(address_id),
            payment_method,
            notes ? notes.trim() : null,
            async (shopIds) => {
                for (const shopId of shopIds) {
                    const availability = await getShopAvailability(shopId);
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
