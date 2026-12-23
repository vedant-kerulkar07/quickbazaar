
import express from "express";

import {
    createRazorpayPayment,
    verifyRazorpayPayment
} from "../controllers/paymentController.js";

import {
    getMyPaymentHistory,
    getMyPaymentDetails
} from "../controllers/paymentHistoryController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const paymentRoutes = express.Router();

// ======================================
// CREATE RAZORPAY ORDER
// ======================================
paymentRoutes.post(
    "/create-order",
    protect,
    authorizeRoles("customer"),
    createRazorpayPayment
);

// ======================================
// VERIFY RAZORPAY PAYMENT
// ======================================
paymentRoutes.post(
    "/verify",
    protect,
    authorizeRoles("customer"),
    verifyRazorpayPayment
);

// ======================================
// GET CUSTOMER PAYMENT HISTORY
// ======================================
paymentRoutes.get(
    "/my",
    protect,
    authorizeRoles("customer"),
    getMyPaymentHistory
);

// ======================================
// GET CUSTOMER PAYMENT DETAILS
// ======================================
paymentRoutes.get(
    "/my/:paymentId",
    protect,
    authorizeRoles("customer"),
    getMyPaymentDetails
);

export default paymentRoutes;
