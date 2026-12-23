
import express from "express";

import {
    getMyAssignedOrders,
    getMyAssignedOrderDetails,
    acceptMyAssignedOrder,
    markMyOrderAsPickedUp,
    markMyOrderAsInTransit,
    markMyOrderAsDelivered,
    markMyOrderAsFailed,
    rejectMyAssignedOrder
} from "../controllers/deliveryBoyOrderController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const deliveryBoyOrderRoutes = express.Router();

// All routes require delivery boy login
deliveryBoyOrderRoutes.use(protect);
deliveryBoyOrderRoutes.use(authorizeRoles("delivery_boy"));

// GET MY ASSIGNED ORDERS
deliveryBoyOrderRoutes.get("/", getMyAssignedOrders);

// ACCEPT ASSIGNED ORDER
deliveryBoyOrderRoutes.patch(
    "/:orderId/accept",
    acceptMyAssignedOrder
);

deliveryBoyOrderRoutes.patch(
    "/:orderId/reject",
    rejectMyAssignedOrder
);

// MARK ORDER AS PICKED UP
deliveryBoyOrderRoutes.patch(
    "/:orderId/pickup",
    markMyOrderAsPickedUp
);

// MARK ORDER AS IN TRANSIT
deliveryBoyOrderRoutes.patch(
    "/:orderId/in-transit",
    markMyOrderAsInTransit
);

// MARK ORDER AS DELIVERED
deliveryBoyOrderRoutes.patch(
    "/:orderId/delivered",
    markMyOrderAsDelivered
);

// MARK ORDER AS FAILED
deliveryBoyOrderRoutes.patch(
    "/:orderId/failed",
    markMyOrderAsFailed
);

// GET ASSIGNED ORDER DETAILS
deliveryBoyOrderRoutes.get(
    "/:orderId",
    getMyAssignedOrderDetails
);

export default deliveryBoyOrderRoutes;
