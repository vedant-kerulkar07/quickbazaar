
import express from "express";

import {
    protect
} from "../middleware/authMiddleware.js";

import {
    authorizeRoles
} from "../middleware/roleMiddleware.js";

import {
    getMyOrders,
    getMyOrderDetails,
    cancelMyOrder
} from "../controllers/customerOrderController.js";

const customerOrderRoutes = express.Router();

// ======================================
// CUSTOMER AUTHENTICATION
// ======================================
customerOrderRoutes.use(
    protect,
    authorizeRoles("customer")
);

// ======================================
// GET CUSTOMER ORDER HISTORY
// ======================================
customerOrderRoutes.get(
    "/",
    getMyOrders
);

// ======================================
// CANCEL CUSTOMER ORDER
// ======================================
customerOrderRoutes.patch(
    "/:orderId/cancel",
    cancelMyOrder
);

// ======================================
// GET CUSTOMER ORDER DETAILS
// ======================================
customerOrderRoutes.get(
    "/:orderId",
    getMyOrderDetails
);

export default customerOrderRoutes;
