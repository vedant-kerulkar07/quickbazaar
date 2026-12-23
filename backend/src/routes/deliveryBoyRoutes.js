import express from "express";
import { rateLimit } from "express-rate-limit";

import {
    createDeliveryBoyAccount,
    approveDeliveryBoy,
    createDeliveryBoy,
    getDeliveryBoys,
    getDeliveryBoyDetails,
    updateDeliveryBoy,
    updateDeliveryBoyAvailability,
    getAllDeliveryBoyPerformance,
    getDeliveryBoyPerformance,
    resendDeliveryBoyInvitation,
    getAdminActiveDeliveryTracking
} from "../controllers/deliveryBoyController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const deliveryBoyRoutes = express.Router();
const invitationLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false
});

// ======================================
// ADMIN AUTHENTICATION
// ======================================
deliveryBoyRoutes.use(protect);
deliveryBoyRoutes.use(authorizeRoles("admin"));

// ======================================
// DELIVERY PARTNER ACCOUNT MANAGEMENT
// ======================================

// Create a new Delivery Partner account
// Sends an email invitation to set a password
deliveryBoyRoutes.post(
    "/accounts",
    invitationLimit,
    createDeliveryBoyAccount
);

deliveryBoyRoutes.get(
    "/active-tracking",
    getAdminActiveDeliveryTracking
);

// Approve a Delivery Partner account
// Requires email verification and password setup
deliveryBoyRoutes.patch(
    "/:deliveryBoyId/approve",
    approveDeliveryBoy
);

deliveryBoyRoutes.post(
    "/:deliveryBoyId/resend-invitation",
    invitationLimit,
    resendDeliveryBoyInvitation
);

// ======================================
// DELIVERY BOY PROFILE MANAGEMENT
// ======================================

// Create delivery boy profile (existing route)
deliveryBoyRoutes.post("/", createDeliveryBoy);

// Get all delivery boys
deliveryBoyRoutes.get("/", getDeliveryBoys);

// ======================================
// DELIVERY BOY PERFORMANCE ROUTES
// ======================================

// Get performance of all delivery boys
deliveryBoyRoutes.get(
    "/performance",
    getAllDeliveryBoyPerformance
);

// Get performance of one delivery boy
deliveryBoyRoutes.get(
    "/:deliveryBoyId/performance",
    getDeliveryBoyPerformance
);

// ======================================
// DELIVERY BOY DETAILS AND UPDATES
// ======================================

// Get delivery boy details
deliveryBoyRoutes.get(
    "/:deliveryBoyId",
    getDeliveryBoyDetails
);

// Update delivery boy profile
deliveryBoyRoutes.put(
    "/:deliveryBoyId",
    updateDeliveryBoy
);

// Update delivery boy availability
deliveryBoyRoutes.patch(
    "/:deliveryBoyId/availability",
    updateDeliveryBoyAvailability
);

export default deliveryBoyRoutes;