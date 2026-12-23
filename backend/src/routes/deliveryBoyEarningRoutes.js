
import express from "express";

import {
    getMyEarningsSummary,
    getMyEarningsHistory,
    getMyEarningDetails,
    getAllDeliveryBoysEarningsController,
    getAdminDeliveryBoyEarningsController
} from "../controllers/deliveryBoyEarningController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const deliveryBoyEarningRoutes = express.Router();

// ======================================
// DELIVERY BOY EARNINGS ROUTES
// ======================================
deliveryBoyEarningRoutes.get(
    "/my/summary",
    protect,
    authorizeRoles("delivery_boy"),
    getMyEarningsSummary
);

deliveryBoyEarningRoutes.get(
    "/my/history",
    protect,
    authorizeRoles("delivery_boy"),
    getMyEarningsHistory
);

deliveryBoyEarningRoutes.get(
    "/my/:earningId",
    protect,
    authorizeRoles("delivery_boy"),
    getMyEarningDetails
);

// ======================================
// ADMIN EARNINGS ROUTES
// ======================================
deliveryBoyEarningRoutes.get(
    "/admin",
    protect,
    authorizeRoles("admin"),
    getAllDeliveryBoysEarningsController
);

deliveryBoyEarningRoutes.get(
    "/admin/:deliveryBoyId",
    protect,
    authorizeRoles("admin"),
    getAdminDeliveryBoyEarningsController
);

export default deliveryBoyEarningRoutes;
