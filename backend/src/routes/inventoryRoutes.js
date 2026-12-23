
import express from "express";

import {
    getLowStockProducts,
    getOutOfStockProducts,
    getInventorySummary,
    adjustProductStock
} from "../controllers/inventoryController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const inventoryRoutes = express.Router();

// ======================================
// SHOP OWNER INVENTORY ROUTES
// ======================================

// GET LOW STOCK PRODUCTS
inventoryRoutes.get(
    "/owner/low-stock",
    protect,
    authorizeRoles("shop_owner"),
    getLowStockProducts
);

// GET OUT OF STOCK PRODUCTS
inventoryRoutes.get(
    "/owner/out-of-stock",
    protect,
    authorizeRoles("shop_owner"),
    getOutOfStockProducts
);

// GET INVENTORY SUMMARY
inventoryRoutes.get(
    "/owner/summary",
    protect,
    authorizeRoles("shop_owner"),
    getInventorySummary
);

// ADJUST PRODUCT STOCK
inventoryRoutes.patch(
    "/owner/:productId/adjust-stock",
    protect,
    authorizeRoles("shop_owner"),
    adjustProductStock
);

export default inventoryRoutes;
