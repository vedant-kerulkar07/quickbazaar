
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
    createShopOwnerAccount,
    approveShopOwnerAccount,
    resendShopOwnerInvitation,
    getAdminOrders,
    getAdminOrderDetails,
    cancelAdminOrder,
    processAdminRefund,
    getAdminReports,
    exportAdminReport
} from "../controllers/adminController.js";

// Shop controllers
import {
    getShops,
    getShopDetails,
    changeShopStatus
} from "../controllers/shopController.js";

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
adminRoutes.post("/shop-owners", createShopOwnerAccount);
adminRoutes.patch("/shop-owners/:shopOwnerId/approve", approveShopOwnerAccount);
adminRoutes.post("/shop-owners/:shopOwnerId/resend-invitation", resendShopOwnerInvitation);

// ======================================
// ADMIN SHOP MANAGEMENT
// ======================================
adminRoutes.get("/shops", getShops);
adminRoutes.get("/shops/:id", getShopDetails);
adminRoutes.patch("/shops/:id/status", changeShopStatus);

// ======================================
// ADMIN ORDER MANAGEMENT
// ======================================
adminRoutes.get("/orders", getAdminOrders);
adminRoutes.get("/orders/:id", getAdminOrderDetails);
adminRoutes.patch("/orders/:id/cancel", sensitiveActionLimit, cancelAdminOrder);

// ======================================
// ADMIN REFUNDS AND REPORTS
// ======================================
adminRoutes.post("/refunds/:refundId/process", sensitiveActionLimit, processAdminRefund);
adminRoutes.get("/reports", getAdminReports);
adminRoutes.get("/reports/export", exportAdminReport);

export default adminRoutes;
