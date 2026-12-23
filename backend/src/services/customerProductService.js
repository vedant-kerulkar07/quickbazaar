
import {
    getCustomerProducts,
    getCustomerProductById
} from "../models/customerProductModel.js";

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

    return await getCustomerProducts({
        shopId,
        search,
        categoryId,
        minPrice,
        maxPrice,
        sort,
        page,
        limit
    });
};

// ======================================
// GET CUSTOMER PRODUCT DETAILS SERVICE
// ======================================
export const getCustomerProductDetailsService = async (
    productId
) => {
    const validProductId = validateId(
        productId,
        "product ID"
    );

    const product = await getCustomerProductById(
        validProductId
    );

    if (!product) {
        throw createError(
            "Product not found or unavailable.",
            404
        );
    }

    return product;
};
