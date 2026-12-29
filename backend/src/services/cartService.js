
import {
    getOrCreateCart,
    getCartItems,
    addProductToCart,
    updateCartItemQuantity,
    removeCartItem,
    clearCustomerCart
} from "../models/cartModel.js";

// ======================================
// CREATE SERVICE ERROR
// ======================================
const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// ======================================
// VALIDATE POSITIVE INTEGER
// ======================================
const validatePositiveInteger = (value, fieldName) => {
    const number = Number(value);

    if (
        !Number.isSafeInteger(number) ||
        number <= 0
    ) {
        throw createError(
            `${fieldName} must be a positive integer.`,
            400
        );
    }

    return number;
};

// ======================================
// VALIDATE QUANTITY
// ======================================
const validateQuantity = (quantity) => {
    const number = validatePositiveInteger(
        quantity,
        "Quantity"
    );

    if (number > 1000) {
        throw createError(
            "Quantity cannot exceed 1000.",
            400
        );
    }

    return number;
};

// ======================================
// HANDLE MODEL ERRORS
// ======================================
const handleModelError = (error) => {
    const errorMessages = {
        CART_NOT_FOUND: {
            message: "Customer cart not found.",
            statusCode: 404
        },
        PRODUCT_NOT_FOUND: {
            message: "Product not found.",
            statusCode: 404
        },
        CART_ITEM_NOT_FOUND: {
            message: "Cart item not found.",
            statusCode: 404
        },
        PRODUCT_UNAVAILABLE: {
            message: "This product or shop is currently unavailable.",
            statusCode: 409
        },
        PRODUCT_VERIFICATION_REQUIRED: {
            message: "This product is not currently approved for purchase.",
            statusCode: 409
        },
        OUT_OF_STOCK: {
            message: "This product is out of stock.",
            statusCode: 409
        },
        INSUFFICIENT_STOCK: {
            message: "Requested quantity exceeds available stock.",
            statusCode: 409
        },
        ADDRESS_NOT_FOUND: {
            message: "Delivery address not found.",
            statusCode: 404
        },
        ADDRESS_INVALID: {
            message: "Complete the delivery address before using it.",
            statusCode: 409
        },
        SHOP_COVERAGE_UNCONFIGURED: {
            message: "This shop is not configured for delivery to that address.",
            statusCode: 409
        },
        SHOP_COVERAGE_INACTIVE: {
            message: "This shop is not currently serviceable to that address.",
            statusCode: 409
        },
        SHOP_COVERAGE_LOCATION_MISSING: {
            message: "Delivery coverage cannot be verified for this address.",
            statusCode: 409
        },
        SHOP_NOT_SERVICEABLE: {
            message: "This shop cannot deliver to that address.",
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
// GET CUSTOMER CART SERVICE
// ======================================
export const getCustomerCartService = async (customerId) => {
    const validCustomerId = validatePositiveInteger(
        customerId,
        "Customer ID"
    );

    const cart = await getOrCreateCart(validCustomerId);

    const items = await getCartItems(validCustomerId);

    // Calculate totals using integer cents
    let subtotalCents = 0;
    let totalItems = 0;

    const formattedItems = items.map((item) => {
        const unitPrice = Number(item.unit_price);

        const itemTotalCents = Math.round(
            unitPrice * 100 * Number(item.quantity)
        );

        subtotalCents += itemTotalCents;
        totalItems += Number(item.quantity);

        return {
            ...item,
            quantity: Number(item.quantity),
            unit_price: unitPrice.toFixed(2),
            item_total: (itemTotalCents / 100).toFixed(2)
        };
    });

    return {
        cart_id: cart.id,
        customer_id: cart.customer_id,
        items: formattedItems,
        summary: {
            total_items: totalItems,
            subtotal: (subtotalCents / 100).toFixed(2)
        }
    };
};

// ======================================
// ADD PRODUCT TO CART SERVICE
// ======================================
export const addProductToCartService = async (
    customerId,
    productId,
    quantity,
    addressId
) => {
    const validCustomerId = validatePositiveInteger(
        customerId,
        "Customer ID"
    );

    const validProductId = validatePositiveInteger(
        productId,
        "Product ID"
    );

    const validQuantity = validateQuantity(quantity);
    const validAddressId = addressId === undefined ||
        addressId === null ||
        addressId === ""
        ? undefined
        : validatePositiveInteger(addressId, "Address ID");

    try {
        return await addProductToCart(
            validCustomerId,
            validProductId,
            validQuantity,
            validAddressId
        );
    } catch (error) {
        handleModelError(error);
    }
};

// ======================================
// UPDATE CART ITEM QUANTITY SERVICE
// ======================================
export const updateCartItemQuantityService = async (
    customerId,
    cartItemId,
    quantity,
    addressId
) => {
    const validCustomerId = validatePositiveInteger(
        customerId,
        "Customer ID"
    );

    const validCartItemId = validatePositiveInteger(
        cartItemId,
        "Cart item ID"
    );

    const validQuantity = validateQuantity(quantity);
    const validAddressId = addressId === undefined ||
        addressId === null ||
        addressId === ""
        ? undefined
        : validatePositiveInteger(addressId, "Address ID");

    try {
        return await updateCartItemQuantity(
            validCustomerId,
            validCartItemId,
            validQuantity,
            validAddressId
        );
    } catch (error) {
        handleModelError(error);
    }
};

// ======================================
// REMOVE CART ITEM SERVICE
// ======================================
export const removeCartItemService = async (
    customerId,
    cartItemId
) => {
    const validCustomerId = validatePositiveInteger(
        customerId,
        "Customer ID"
    );

    const validCartItemId = validatePositiveInteger(
        cartItemId,
        "Cart item ID"
    );

    try {
        return await removeCartItem(
            validCustomerId,
            validCartItemId
        );
    } catch (error) {
        handleModelError(error);
    }
};

// ======================================
// CLEAR CUSTOMER CART SERVICE
// ======================================
export const clearCustomerCartService = async (customerId) => {
    const validCustomerId = validatePositiveInteger(
        customerId,
        "Customer ID"
    );

    try {
        return await clearCustomerCart(validCustomerId);
    } catch (error) {
        handleModelError(error);
    }
};
