
import express from "express";

import {
    getMyOrders,
    getMyOrderDetails,
    updateMyOrderStatus
} from "../controllers/ownerOrderController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const ownerOrderRoutes = express.Router();

// All routes require shop owner authentication
ownerOrderRoutes.use(protect);
ownerOrderRoutes.use(authorizeRoles("shop_owner"));

// ======================================
// SHOP OWNER ORDER ROUTES
// ======================================

// GET all orders
ownerOrderRoutes.get("/", getMyOrders);

// GET order details
ownerOrderRoutes.get("/:orderId", getMyOrderDetails);

// UPDATE order status
ownerOrderRoutes.patch("/:orderId/status", updateMyOrderStatus);

export default ownerOrderRoutes;
