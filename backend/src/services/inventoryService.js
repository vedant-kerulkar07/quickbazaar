
import {
    getLowStockProductsByOwner,
    getOutOfStockProductsByOwner,
    getInventorySummaryByOwner,
    adjustProductStockByOwner
} from "../models/productModel.js";

// ======================================
// VALIDATE DELIVERY BOY / SHOP OWNER ID
// ======================================
const validateShopOwnerId = (shopOwnerId) => {
    if (
        !Number.isInteger(Number(shopOwnerId)) ||
        Number(shopOwnerId) <= 0
    ) {
        throw new Error("INVALID_SHOP_OWNER_ID");
    }

    return Number(shopOwnerId);
};

// ======================================
// VALIDATE PRODUCT ID
// ======================================
const validateProductId = (productId) => {
    if (
        !Number.isInteger(Number(productId)) ||
        Number(productId) <= 0
    ) {
        throw new Error("INVALID_PRODUCT_ID");
    }

    return Number(productId);
};

// ======================================
// VALIDATE LOW STOCK THRESHOLD
// ======================================
const validateThreshold = (threshold = 5) => {
    const value = Number(threshold);

    if (
        !Number.isInteger(value) ||
        value < 1 ||
        value > 100000
    ) {
        throw new Error("INVALID_STOCK_THRESHOLD");
    }

    return value;
};

// ======================================
// VALIDATE STOCK ADJUSTMENT
// ======================================
const validateQuantityChange = (quantityChange) => {
    const value = Number(quantityChange);

    if (
        !Number.isInteger(value) ||
        value === 0 ||
        Math.abs(value) > 100000
    ) {
        throw new Error("INVALID_STOCK_ADJUSTMENT");
    }

    return value;
};

// ======================================
// GET LOW STOCK PRODUCTS SERVICE
// ======================================
export const getLowStockProductsService = async ({
    shopOwnerId,
    threshold = 5
}) => {
    const validOwnerId = validateShopOwnerId(shopOwnerId);
    const validThreshold = validateThreshold(threshold);

    return await getLowStockProductsByOwner(
        validOwnerId,
        validThreshold
    );
};

// ======================================
// GET OUT OF STOCK PRODUCTS SERVICE
// ======================================
export const getOutOfStockProductsService = async (
    shopOwnerId
) => {
    const validOwnerId = validateShopOwnerId(shopOwnerId);

    return await getOutOfStockProductsByOwner(
        validOwnerId
    );
};

// ======================================
// GET INVENTORY SUMMARY SERVICE
// ======================================
export const getInventorySummaryService = async ({
    shopOwnerId,
    threshold = 5
}) => {
    const validOwnerId = validateShopOwnerId(shopOwnerId);
    const validThreshold = validateThreshold(threshold);

    return await getInventorySummaryByOwner(
        validOwnerId,
        validThreshold
    );
};

// ======================================
// ADJUST PRODUCT STOCK SERVICE
// ======================================
export const adjustProductStockService = async ({
    productId,
    shopOwnerId,
    quantityChange
}) => {
    const validProductId = validateProductId(productId);
    const validOwnerId = validateShopOwnerId(shopOwnerId);
    const validChange = validateQuantityChange(quantityChange);

    const result = await adjustProductStockByOwner(
        validProductId,
        validOwnerId,
        validChange
    );

    if (result.affectedRows === 0) {
        throw new Error(
            "PRODUCT_NOT_FOUND_OR_INSUFFICIENT_STOCK"
        );
    }

    return {
        product_id: validProductId,
        quantity_change: validChange,
        message: "Product stock adjusted successfully"
    };
};
