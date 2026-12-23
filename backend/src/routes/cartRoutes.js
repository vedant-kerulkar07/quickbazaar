
import express from "express";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

import {
    getCustomerCart,
    addProductToCart,
    updateCartItemQuantity,
    removeCartItem,
    clearCustomerCart
} from "../controllers/cartController.js";

const cartRoutes = express.Router();

// ======================================
// CUSTOMER CART ROUTES
// ======================================

// Protect all cart routes
cartRoutes.use(protect, authorizeRoles("customer"));

// Get customer's cart
cartRoutes.get("/", getCustomerCart);

// Add product to cart
cartRoutes.post("/items", addProductToCart);

// Update cart item quantity
cartRoutes.put("/items/:itemId", updateCartItemQuantity);

// Remove specific cart item
cartRoutes.delete("/items/:itemId", removeCartItem);

// Clear entire cart
cartRoutes.delete("/", clearCustomerCart);

export default cartRoutes;
