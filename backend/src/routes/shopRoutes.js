
import express from "express";

import {
    requireCustomerForAddressDiscovery
} from "../middleware/customerAddressDiscoveryAuth.js";

import {
    getCustomerShopAvailability,
    getCustomerDeliverySlots
} from "../controllers/customerAvailabilityController.js";

import {
    getCustomerShops,
    getCustomerShopDetails
} from "../controllers/customerShopController.js";

const shopRoutes = express.Router();

// ======================================
// CUSTOMER SHOP DISCOVERY
// ======================================

// Get all customer-visible shops
shopRoutes.get(
    "/",
    requireCustomerForAddressDiscovery,
    getCustomerShops
);

// Get individual shop details
shopRoutes.get("/:shopId", getCustomerShopDetails);

// ======================================
// CUSTOMER SHOP AVAILABILITY
// ======================================

// Get current shop availability
shopRoutes.get(
    "/:shopId/availability",
    getCustomerShopAvailability
);

// Get available delivery slots
shopRoutes.get(
    "/:shopId/delivery-slots",
    getCustomerDeliverySlots
);

export default shopRoutes;
