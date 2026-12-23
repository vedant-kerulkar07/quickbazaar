
import express from "express";

import {
    getCustomerCategories,
    getCustomerCategoryDetails,
    getCustomerCategoryBySlug
} from "../controllers/customerCategoryController.js";

import {
    getCustomerCategoryProducts
} from "../controllers/customerProductController.js";

const customerCategoryRoutes = express.Router();

// ======================================
// CUSTOMER CATEGORY DISCOVERY
// ======================================

// Get all active categories
customerCategoryRoutes.get(
    "/",
    getCustomerCategories
);

// Get category details by slug
customerCategoryRoutes.get(
    "/slug/:slug",
    getCustomerCategoryBySlug
);

// ======================================
// CUSTOMER CATEGORY PRODUCTS
// ======================================

// Get products belonging to a category
customerCategoryRoutes.get(
    "/:categoryId/products",
    getCustomerCategoryProducts
);

// ======================================
// CUSTOMER CATEGORY DETAILS
// ======================================

// Keep this route last
customerCategoryRoutes.get(
    "/:categoryId",
    getCustomerCategoryDetails
);

export default customerCategoryRoutes;
