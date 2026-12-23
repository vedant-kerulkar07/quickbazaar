
import express from "express";

import {
    protect
} from "../middleware/authMiddleware.js";

import {
    authorizeRoles
} from "../middleware/roleMiddleware.js";

import {
    createCustomerAddress,
    getCustomerAddresses,
    getCustomerAddressDetails,
    updateCustomerAddress,
    deleteCustomerAddress,
    setDefaultCustomerAddress
} from "../controllers/customerAddressController.js";

const customerAddressRoutes = express.Router();

// ======================================
// CUSTOMER AUTHENTICATION
// ======================================
customerAddressRoutes.use(
    protect,
    authorizeRoles("customer")
);

// ======================================
// ADDRESS ROUTES
// ======================================

// Create address
customerAddressRoutes.post(
    "/",
    createCustomerAddress
);

// Get all addresses
customerAddressRoutes.get(
    "/",
    getCustomerAddresses
);

// Set default address
customerAddressRoutes.patch(
    "/:addressId/default",
    setDefaultCustomerAddress
);

// Get address details
customerAddressRoutes.get(
    "/:addressId",
    getCustomerAddressDetails
);

// Update address
customerAddressRoutes.put(
    "/:addressId",
    updateCustomerAddress
);

// Delete address
customerAddressRoutes.delete(
    "/:addressId",
    deleteCustomerAddress
);

export default customerAddressRoutes;
