
import express from "express";

import {
    protect
} from "../middleware/authMiddleware.js";

import {
    authorizeRoles
} from "../middleware/roleMiddleware.js";

import {
    createCustomerOrder
} from "../controllers/orderController.js";

const orderRoutes = express.Router();

// ======================================
// CUSTOMER AUTHENTICATION
// ======================================
orderRoutes.use(
    protect,
    authorizeRoles("customer")
);

// ======================================
// PLACE CUSTOMER ORDER
// ======================================
orderRoutes.post(
    "/",
    createCustomerOrder
);

export default orderRoutes;
