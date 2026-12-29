
import express from "express";
import { rateLimit } from "express-rate-limit";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

// Admin controllers
import {
    getAdminDashboard,
    getUsers,
    getUserDetails,
    changeUserStatus,
    getAdminShopOwners,
    getAdminShopOwnerDetails,
    getEligibleAdminShopOwners,
    createShopOwnerAccount,
    approveShopOwnerAccount,
    resendShopOwnerInvitation,
    getAdminOrders,
    getAdminOrderDetails,
    cancelAdminOrder,
    processAdminRefund,
    getAdminReports,
    exportAdminReport,
    getAdminProductVerifications,
    getAdminProductVerificationDetails,
    approveAdminProductVerification,
    rejectAdminProductVerification,
    requestAdminProductCorrection,
    retryAdminProductVerification
} from "../controllers/adminController.js";

// Shop controllers
import {
    getShops,
    getShopDetails,
    changeShopStatus,
    createAdminShop,
    updateAdminShop,
    changeShopOwner
} from "../controllers/shopController.js";
import {
    getAdminShopDeliveryCoverage,
    saveAdminShopDeliveryCoverage,
    deactivateAdminShopDeliveryCoverage
} from "../controllers/adminShopDeliveryCoverageController.js";

const adminRoutes = express.Router();

// ======================================
// ADMIN AUTHORIZATION
// All routes below require admin access
// ======================================
adminRoutes.use(protect, authorizeRoles("admin"));

const sensitiveActionLimit = rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false
});

// ======================================
// ADMIN DASHBOARD
// ======================================
adminRoutes.get("/dashboard", getAdminDashboard);

// ======================================
// ADMIN USER MANAGEMENT
// ======================================
adminRoutes.get("/users", getUsers);
adminRoutes.get("/users/:id", getUserDetails);
adminRoutes.patch("/users/:id/status", changeUserStatus);

// ======================================
// SHOP OWNER MANAGEMENT
// ======================================
adminRoutes.get("/shop-owners", getAdminShopOwners);
adminRoutes.get("/shop-owners/eligible", getEligibleAdminShopOwners);
adminRoutes.get("/shop-owners/:shopOwnerId", getAdminShopOwnerDetails);
adminRoutes.post("/shop-owners", sensitiveActionLimit, createShopOwnerAccount);
adminRoutes.patch("/shop-owners/:shopOwnerId/approve", sensitiveActionLimit, approveShopOwnerAccount);
adminRoutes.post("/shop-owners/:shopOwnerId/resend-invitation", sensitiveActionLimit, resendShopOwnerInvitation);

// ======================================
// ADMIN SHOP MANAGEMENT
// ======================================
adminRoutes.get("/shops", getShops);
adminRoutes.get("/shops/:id", getShopDetails);
adminRoutes.post("/shops", sensitiveActionLimit, createAdminShop);
adminRoutes.put("/shops/:id", sensitiveActionLimit, updateAdminShop);
adminRoutes.patch("/shops/:id/owner", sensitiveActionLimit, changeShopOwner);
adminRoutes.patch("/shops/:id/status", changeShopStatus);
adminRoutes.get(
    "/shops/:id/delivery-coverage",
    getAdminShopDeliveryCoverage
);
adminRoutes.put(
    "/shops/:id/delivery-coverage",
    sensitiveActionLimit,
    saveAdminShopDeliveryCoverage
);
adminRoutes.delete(
    "/shops/:id/delivery-coverage",
    sensitiveActionLimit,
    deactivateAdminShopDeliveryCoverage
);

// ======================================
// ADMIN ORDER MANAGEMENT
// ======================================
adminRoutes.get("/orders", getAdminOrders);
adminRoutes.get("/orders/:id", getAdminOrderDetails);
adminRoutes.patch("/orders/:id/cancel", sensitiveActionLimit, cancelAdminOrder);

// ======================================
// PRODUCT VERIFICATION
// ======================================
adminRoutes.get("/product-verifications", getAdminProductVerifications);
adminRoutes.get(
    "/product-verifications/:productId",
    getAdminProductVerificationDetails
);
adminRoutes.post(
    "/product-verifications/:productId/approve",
    sensitiveActionLimit,
    approveAdminProductVerification
);
adminRoutes.post(
    "/product-verifications/:productId/reject",
    sensitiveActionLimit,
    rejectAdminProductVerification
);
adminRoutes.post(
    "/product-verifications/:productId/correction",
    sensitiveActionLimit,
    requestAdminProductCorrection
);
adminRoutes.post(
    "/product-verifications/:productId/retry",
    sensitiveActionLimit,
    retryAdminProductVerification
);

// ======================================
// ADMIN REFUNDS AND REPORTS
// ======================================
adminRoutes.post("/refunds/:refundId/process", sensitiveActionLimit, processAdminRefund);
adminRoutes.get("/reports", getAdminReports);
adminRoutes.get("/reports/export", exportAdminReport);

export default adminRoutes;
