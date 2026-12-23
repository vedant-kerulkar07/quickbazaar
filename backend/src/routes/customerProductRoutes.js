
import express from "express";

import {
    getCustomerProducts,
    getCustomerProductDetails
} from "../controllers/customerProductController.js";

const customerProductRoutes = express.Router();

// ======================================
// CUSTOMER PRODUCT ROUTES
// ======================================

// Browse and search products
customerProductRoutes.get("/", getCustomerProducts);

// Get individual product details
customerProductRoutes.get(
    "/:productId",
    getCustomerProductDetails
);

export default customerProductRoutes;
