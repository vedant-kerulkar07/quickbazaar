import express from "express";
import { rateLimit } from "express-rate-limit";

import {
    updateDeliveryBoyLocation,
    updateMyDeliveryAvailability
} from "../controllers/deliveryBoyLocationController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const deliveryBoyLocationRoutes = express.Router();
const locationUpdateLimit = rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false
});

// ======================================
// UPDATE DELIVERY BOY GPS LOCATION
// ======================================
deliveryBoyLocationRoutes.put(
    "/",
    protect,
    authorizeRoles("delivery_boy"),
    locationUpdateLimit,
    updateDeliveryBoyLocation
);

deliveryBoyLocationRoutes.patch(
    "/availability",
    protect,
    authorizeRoles("delivery_boy"),
    updateMyDeliveryAvailability
);

export default deliveryBoyLocationRoutes;