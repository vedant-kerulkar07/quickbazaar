import {
    getAllShops,
    getShopById,
    updateShopStatus
} from "../models/shopModel.js";

// ======================================
// ALLOWED SHOP STATUSES
// ======================================
const allowedShopStatuses = [
    "pending",
    "active",
    "inactive",
    "blocked"
];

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
    const id = Number(shopId);

    if (!Number.isSafeInteger(id) || id < 1) {
        throw createError("Invalid shop ID");
    }

    return id;
};

// ======================================
// GET ALL SHOPS SERVICE
// ======================================
export const getShopsService = async (filters = {}) => {
    const {
        search = "",
        status = "",
        page = 1,
        limit = 10
    } = filters;

    if (
        typeof search !== "string" ||
        typeof status !== "string"
    ) {
        throw createError("Invalid filter values");
    }

    if (
        status &&
        !allowedShopStatuses.includes(status)
    ) {
        throw createError("Invalid shop status");
    }

    const currentPage = Number(page);
    const pageLimit = Number(limit);

    if (
        !Number.isInteger(currentPage) ||
        currentPage < 1 ||
        !Number.isInteger(pageLimit) ||
        pageLimit < 1 ||
        pageLimit > 100
    ) {
        throw createError("Invalid pagination values");
    }

    const shops = await getAllShops({
        search: search.trim(),
        status,
        page: currentPage,
        limit: pageLimit
    });

    return {
        count: shops.length,
        page: currentPage,
        limit: pageLimit,
        shops
    };
};

// ======================================
// GET SHOP DETAILS SERVICE
// ======================================
export const getShopDetailsService = async (shopId) => {
    const id = validateShopId(shopId);

    const shop = await getShopById(id);

    if (!shop) {
        throw createError("Shop not found", 404);
    }

    return shop;
};

// ======================================
// CHANGE SHOP STATUS SERVICE
// ======================================
export const changeShopStatusService = async (
    shopId,
    status
) => {
    const id = validateShopId(shopId);

    if (
        typeof status !== "string" ||
        !allowedShopStatuses.includes(status)
    ) {
        throw createError("Invalid shop status");
    }

    const shop = await getShopById(id);

    if (!shop) {
        throw createError("Shop not found", 404);
    }

    await updateShopStatus(id, status);

    return {
        message: `Shop status updated to ${status}`
    };
};