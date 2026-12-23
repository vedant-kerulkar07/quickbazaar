
import {
    getCustomerShops,
    getCustomerShopById
} from "../models/customerShopModel.js";

// ======================================
// CREATE SERVICE ERROR
// ======================================
const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// ======================================
// VALIDATE SHOP ID
// ======================================
const validateShopId = (shopId) => {
    if (
        !/^[1-9]\d*$/.test(String(shopId)) ||
        !Number.isSafeInteger(Number(shopId))
    ) {
        throw createError("Invalid shop ID.");
    }

    return Number(shopId);
};

// ======================================
// GET CUSTOMER SHOPS SERVICE
// ======================================
export const getCustomerShopsService = async (filters = {}) => {
    const search = String(filters.search || "").trim();
    const city = String(filters.city || "").trim();

    const page = Number(filters.page ?? 1);
    const limit = Number(filters.limit ?? 10);

    if (search.length > 100) {
        throw createError("Search cannot exceed 100 characters.");
    }

    if (city.length > 100) {
        throw createError("City cannot exceed 100 characters.");
    }

    if (
        !Number.isInteger(page) ||
        page < 1
    ) {
        throw createError("Invalid page number.");
    }

    if (
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 50
    ) {
        throw createError("Limit must be between 1 and 50.");
    }

    return await getCustomerShops({
        search,
        city,
        page,
        limit
    });
};

// ======================================
// GET CUSTOMER SHOP DETAILS SERVICE
// ======================================
export const getCustomerShopDetailsService = async (shopId) => {
    const validShopId = validateShopId(shopId);

    const shop = await getCustomerShopById(validShopId);

    if (!shop) {
        throw createError(
            "Shop not found or unavailable.",
            404
        );
    }

    return shop;
};
