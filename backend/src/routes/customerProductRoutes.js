
import express from "express";
import {
    requireCustomerForAddressDiscovery
} from "../middleware/customerAddressDiscoveryAuth.js";

import {
    getCustomerProducts,
    getCustomerProductDetails
} from "../controllers/customerProductController.js";

const customerProductRoutes = express.Router();

// ======================================
// CUSTOMER PRODUCT ROUTES
// ======================================

// Browse and search products
customerProductRoutes.get(
    "/",
    requireCustomerForAddressDiscovery,
    getCustomerProducts
);

// Get individual product details
customerProductRoutes.get(
    "/:productId",
    requireCustomerForAddressDiscovery,
    getCustomerProductDetails
);

export default customerProductRoutes;
