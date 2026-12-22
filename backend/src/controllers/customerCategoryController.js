
import {
    getCustomerCategoriesService,
    getCustomerCategoryDetailsService,
    getCustomerCategoryBySlugService
} from "../services/customerCategoryService.js";

// ======================================
// GET ALL CUSTOMER CATEGORIES
// ======================================
export const getCustomerCategories = async (req, res) => {
    try {
        const result = await getCustomerCategoriesService({
            search: req.query.search,
            page: req.query.page,
            limit: req.query.limit
        });

        return res.status(200).json({
            success: true,
            message: "Categories fetched successfully.",
            data: result.categories,
            pagination: result.pagination
        });

    } catch (error) {
        console.error("Get customer categories error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to fetch categories."
        });
    }
};

// ======================================
// GET CUSTOMER CATEGORY DETAILS BY ID
// ======================================
export const getCustomerCategoryDetails = async (req, res) => {
    try {
        const category = await getCustomerCategoryDetailsService(
            req.params.categoryId
        );

        return res.status(200).json({
            success: true,
            message: "Category details fetched successfully.",
            data: category
        });

    } catch (error) {
        console.error("Get customer category details error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to fetch category details."
        });
    }
};

// ======================================
// GET CUSTOMER CATEGORY DETAILS BY SLUG
// ======================================
export const getCustomerCategoryBySlug = async (req, res) => {
    try {
        const category = await getCustomerCategoryBySlugService(
            req.params.slug
        );

        return res.status(200).json({
            success: true,
            message: "Category details fetched successfully.",
            data: category
        });

    } catch (error) {
        console.error("Get customer category by slug error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to fetch category."
        });
    }
};
