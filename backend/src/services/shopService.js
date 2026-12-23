import {
    getAllShops,
    getShopById,
    updateShopStatus
} from "../models/shopModel.js";
import {
    createAdminShop,
    updateAdminShop,
    assignShopOwner
} from "../models/ownerShopModel.js";
import {
    validateShopData,
    generateShopSlug
} from "./ownerShopService.js";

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

    if (search.length > 100) {
        throw createError("Search cannot exceed 100 characters");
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

    const result = await getAllShops({
        search: search.trim(),
        status,
        page: currentPage,
        limit: pageLimit
    });

    return {
        count: result.total,
        total: result.total,
        page: currentPage,
        limit: pageLimit,
        shops: result.shops
    };
};

const validateAdminShopData = (data, isUpdate = false) => {
    if (
        !data ||
        typeof data.phone !== "string" ||
        !data.phone.trim() ||
        typeof data.email !== "string" ||
        !data.email.trim()
    ) {
        throw createError("Shop phone and email are required.");
    }

    const shopData = validateShopData(data, isUpdate);
    if (
        shopData.email.length > 150 ||
        (shopData.description && shopData.description.length > 2000)
    ) {
        throw createError("One or more shop details are too long.");
    }

    return shopData;
};

export const createAdminShopService = async (data) => {
    const shopOwnerId = Number(data?.shop_owner_id);
    if (!Number.isSafeInteger(shopOwnerId) || shopOwnerId < 1) {
        throw createError("Select an eligible Shop Owner.");
    }

    const shopData = validateAdminShopData(data);
    try {
        const shopId = await createAdminShop({
            shop_owner_id: shopOwnerId,
            ...shopData,
            slug: generateShopSlug(shopData.shop_name)
        });
        return await getShopDetailsService(shopId);
    } catch (error) {
        if (error.message === "SHOP_OWNER_NOT_ELIGIBLE") {
            throw createError(
                "Only active, verified Shop Owners can be assigned.",
                400
            );
        }
        if (error.code === "ER_DUP_ENTRY") {
            throw createError("A shop with these details already exists.", 409);
        }
        throw error;
    }
};

export const updateAdminShopService = async (shopId, data) => {
    const id = validateShopId(shopId);
    const existing = await getShopById(id);
    if (!existing) {
        throw createError("Shop not found", 404);
    }

    const shopData = validateAdminShopData(data, true);
    const slug = shopData.shop_name === existing.shop_name
        ? existing.slug
        : generateShopSlug(shopData.shop_name);

    try {
        await updateAdminShop(id, { ...shopData, slug });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            throw createError("A shop with these details already exists.", 409);
        }
        throw error;
    }

    return await getShopDetailsService(id);
};

export const assignShopOwnerService = async (shopId, shopOwnerId) => {
    const id = validateShopId(shopId);
    const ownerId = Number(shopOwnerId);
    if (!Number.isSafeInteger(ownerId) || ownerId < 1) {
        throw createError("Select an eligible Shop Owner.");
    }

    try {
        await assignShopOwner(id, ownerId);
    } catch (error) {
        if (error.message === "SHOP_NOT_FOUND") {
            throw createError("Shop not found.", 404);
        }
        if (error.message === "SHOP_OWNER_NOT_ELIGIBLE") {
            throw createError(
                "Only active, verified Shop Owners can be assigned.",
                400
            );
        }
        throw error;
    }

    return await getShopDetailsService(id);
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