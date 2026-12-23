
import {
    getCustomerCategories,
    getCustomerCategoryById,
    getCustomerCategoryBySlug
} from "../models/customerCategoryModel.js";

// ======================================
// CREATE SERVICE ERROR
// ======================================
const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// ======================================
// VALIDATE CATEGORY ID
// ======================================
const validateCategoryId = (categoryId) => {
    const id = Number(categoryId);

    if (
        !Number.isSafeInteger(id) ||
        id <= 0
    ) {
        throw createError("Invalid category ID.", 400);
    }

    return id;
};

// ======================================
// GET CUSTOMER CATEGORIES SERVICE
// ======================================
export const getCustomerCategoriesService = async (filters = {}) => {
    const {
        search = "",
        page = 1,
        limit = 10
    } = filters;

    // Validate search
    if (typeof search !== "string" || search.length > 100) {
        throw createError("Search must not exceed 100 characters.", 400);
    }

    // Validate page
    const pageNumber = Number(page);

    if (
        !Number.isInteger(pageNumber) ||
        pageNumber < 1
    ) {
        throw createError("Page must be a positive integer.", 400);
    }

    // Validate limit
    const limitNumber = Number(limit);

    if (
        !Number.isInteger(limitNumber) ||
        limitNumber < 1 ||
        limitNumber > 50
    ) {
        throw createError("Limit must be between 1 and 50.", 400);
    }

    return await getCustomerCategories({
        search: search.trim(),
        page: pageNumber,
        limit: limitNumber
    });
};

// ======================================
// GET CATEGORY DETAILS BY ID SERVICE
// ======================================
export const getCustomerCategoryDetailsService = async (categoryId) => {
    const id = validateCategoryId(categoryId);

    const category = await getCustomerCategoryById(id);

    if (!category) {
        throw createError("Category not found.", 404);
    }

    return category;
};

// ======================================
// GET CATEGORY DETAILS BY SLUG SERVICE
// ======================================
export const getCustomerCategoryBySlugService = async (slug) => {
    if (
        typeof slug !== "string" ||
        !slug.trim() ||
        slug.length > 120
    ) {
        throw createError("Invalid category slug.", 400);
    }

    const category = await getCustomerCategoryBySlug(slug.trim());

    if (!category) {
        throw createError("Category not found.", 404);
    }

    return category;
};
