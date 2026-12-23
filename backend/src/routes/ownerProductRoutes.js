
import express from "express";

import {
    createMyProduct,
    getMyProducts,
    getMyProductDetails,
    updateMyProduct,
    updateMyProductStock,
    changeMyProductStatus,
    deleteMyProduct
} from "../controllers/ownerProductController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const ownerProductRoutes = express.Router();

// All routes require shop owner authentication
ownerProductRoutes.use(protect, authorizeRoles("shop_owner"));

// ======================================
// PRODUCT MANAGEMENT ROUTES
// ======================================

// Create product
ownerProductRoutes.post("/", createMyProduct);

// Get all products belonging to logged-in owner
ownerProductRoutes.get("/", getMyProducts);

// Get single product
ownerProductRoutes.get("/:productId", getMyProductDetails);

// Update product
ownerProductRoutes.put("/:productId", updateMyProduct);

// Update product stock
ownerProductRoutes.patch("/:productId/stock", updateMyProductStock);

// Change product status
ownerProductRoutes.patch("/:productId/status", changeMyProductStatus);

// Delete product
ownerProductRoutes.delete("/:productId", deleteMyProduct);

export default ownerProductRoutes;
