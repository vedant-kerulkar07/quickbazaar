
import {
    getCustomerProducts,
    getCustomerProductById
} from "../models/customerProductModel.js";
import {
    getCustomerDeliveryLocationById
} from "../models/customerAddressModel.js";
import { isDiscoveryCoverageEnabled } from "../config/featureFlags.js";
import {
    getValidCustomerDeliveryCoordinates
} from "../utils/customerDeliveryLocation.js";

// ======================================
// CREATE SERVICE ERROR
// ======================================
const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// ======================================
// VALIDATE POSITIVE INTEGER ID
// ======================================
const validateId = (value, fieldName) => {
    if (
        !/^[1-9]\d*$/.test(String(value)) ||
        !Number.isSafeInteger(Number(value))
    ) {
        throw createError(`Invalid ${fieldName}.`);
    }

    return Number(value);
};

// ======================================
// VALIDATE OPTIONAL PRICE
// ======================================
const validatePrice = (value, fieldName) => {
    if (value === undefined || value === null || value === "") {
        return null;
    }

    const price = Number(value);

    if (
        !Number.isFinite(price) ||
        price < 0 ||
        price > 99999999.99
    ) {
        throw createError(`Invalid ${fieldName}.`);
    }

    return price;
};

const getDeliveryCoverageForCustomer = async (filters = {}) => {
    if (!isDiscoveryCoverageEnabled()) {
        return null;
    }

    if (
        filters.latitude !== undefined ||
        filters.longitude !== undefined
    ) {
        throw createError(
            "Use an owned saved address instead of supplied coordinates."
        );
    }

    const customerId = Number(filters.customerId);
    if (
        !Number.isSafeInteger(customerId) ||
        customerId < 1
    ) {
        throw createError(
            "An authenticated customer is required.",
            401
        );
    }

    if (
        !/^[1-9]\d*$/.test(String(filters.addressId)) ||
        !Number.isSafeInteger(Number(filters.addressId))
    ) {
        throw createError("A valid addressId is required.");
    }

    const address = await getCustomerDeliveryLocationById(
        customerId,
        Number(filters.addressId)
    );
    if (!address) {
        throw createError("Address not found.", 404);
    }

    const coordinates = getValidCustomerDeliveryCoordinates(address);
    return {
        postalCode: String(address.postal_code || "").trim(),
        latitude: coordinates?.latitude ?? null,
        longitude: coordinates?.longitude ?? null
    };
};

// ======================================
// GET CUSTOMER PRODUCTS SERVICE
// ======================================
export const getCustomerProductsService = async (filters = {}) => {
    const shopId = filters.shopId
        ? validateId(filters.shopId, "shop ID")
        : null;

    const categoryId = filters.categoryId
        ? validateId(filters.categoryId, "category ID")
        : null;

    const search = String(filters.search || "").trim();

    if (search.length > 100) {
        throw createError(
            "Search cannot exceed 100 characters."
        );
    }

    const minPrice = validatePrice(
        filters.minPrice,
        "minimum price"
    );

    const maxPrice = validatePrice(
        filters.maxPrice,
        "maximum price"
    );

    if (
        minPrice !== null &&
        maxPrice !== null &&
        minPrice > maxPrice
    ) {
        throw createError(
            "Minimum price cannot exceed maximum price."
        );
    }

    const allowedSortOptions = [
        "newest",
        "oldest",
        "price_low",
        "price_high",
        "name_asc",
        "name_desc"
    ];

    const sort = filters.sort || "newest";

    if (!allowedSortOptions.includes(sort)) {
        throw createError("Invalid sorting option.");
    }

    const page = Number(filters.page ?? 1);
    const limit = Number(filters.limit ?? 10);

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
        throw createError(
            "Limit must be between 1 and 50."
        );
    }

    const deliveryCoverage =
        await getDeliveryCoverageForCustomer(filters);

    return await getCustomerProducts({
        shopId,
        search,
        categoryId,
        minPrice,
        maxPrice,
        sort,
        page,
        limit,
        deliveryCoverage
    });
};

// ======================================
// GET CUSTOMER PRODUCT DETAILS SERVICE
// ======================================
export const getCustomerProductDetailsService = async (
    productId,
    filters = {}
) => {
    const validProductId = validateId(
        productId,
        "product ID"
    );

    const deliveryCoverage =
        await getDeliveryCoverageForCustomer(filters);
    const product = await getCustomerProductById(
        validProductId,
        deliveryCoverage
    );

    if (!product) {
        throw createError(
            "Product not found or unavailable.",
            404
        );
    }

    return product;
};
