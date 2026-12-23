
import express from "express";

import {
    getAllPendingDeliveryPaymentsController,
    getDeliveryBoyPendingPaymentsController,
    markDeliveryEarningAsPaidController,
    getDeliveryBoyPaymentHistoryController,
    getDeliveryBoyPaymentSummaryController,
    getAllDeliveryBoysPaymentHistoryController
} from "../controllers/deliveryBoyPaymentController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const deliveryBoyPaymentRoutes = express.Router();

// ======================================
// DELIVERY BOY PAYMENT ROUTES
// ======================================

// Get my pending payments
deliveryBoyPaymentRoutes.get(
    "/my/pending",
    protect,
    authorizeRoles("delivery_boy"),
    getDeliveryBoyPendingPaymentsController
);

// Get my payment history
deliveryBoyPaymentRoutes.get(
    "/my/history",
    protect,
    authorizeRoles("delivery_boy"),
    getDeliveryBoyPaymentHistoryController
);

// Get my payment summary
deliveryBoyPaymentRoutes.get(
    "/my/summary",
    protect,
    authorizeRoles("delivery_boy"),
    getDeliveryBoyPaymentSummaryController
);

// ======================================
// ADMIN PAYMENT ROUTES
// ======================================

// Get all delivery boys' pending payments
deliveryBoyPaymentRoutes.get(
    "/admin/pending",
    protect,
    authorizeRoles("admin"),
    getAllPendingDeliveryPaymentsController
);

// Mark an earning as paid
deliveryBoyPaymentRoutes.patch(
    "/admin/:earningId/mark-paid",
    protect,
    authorizeRoles("admin"),
    markDeliveryEarningAsPaidController
);

// Get all delivery boys' payment history
deliveryBoyPaymentRoutes.get(
    "/admin/history",
    protect,
    authorizeRoles("admin"),
    getAllDeliveryBoysPaymentHistoryController
);

export default deliveryBoyPaymentRoutes;
