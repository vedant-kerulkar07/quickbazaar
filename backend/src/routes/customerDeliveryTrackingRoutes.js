
import express from "express";

import {
    getCustomerDeliveryTracking,
    getCustomerDeliveryLocationHistory
} from "../controllers/customerDeliveryTrackingController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const customerDeliveryTrackingRoutes = express.Router();

// ======================================
// GET CUSTOMER DELIVERY TRACKING
// ======================================
customerDeliveryTrackingRoutes.get(
    "/:shopOrderId",
    protect,
    authorizeRoles("customer"),
    getCustomerDeliveryTracking
);

// ======================================
// GET CUSTOMER DELIVERY LOCATION HISTORY
// ======================================
customerDeliveryTrackingRoutes.get(
    "/:shopOrderId/location-history",
    protect,
    authorizeRoles("customer"),
    getCustomerDeliveryLocationHistory
);

export default customerDeliveryTrackingRoutes;
