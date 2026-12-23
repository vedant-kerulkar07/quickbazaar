import express from "express";

import {
    updateDeliveryBoyLocation,
    updateMyDeliveryAvailability
} from "../controllers/deliveryBoyLocationController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const deliveryBoyLocationRoutes = express.Router();

// ======================================
// UPDATE DELIVERY BOY GPS LOCATION
// ======================================
deliveryBoyLocationRoutes.put(
    "/",
    protect,
    authorizeRoles("delivery_boy"),
    updateDeliveryBoyLocation
);

deliveryBoyLocationRoutes.patch(
    "/availability",
    protect,
    authorizeRoles("delivery_boy"),
    updateMyDeliveryAvailability
);

export default deliveryBoyLocationRoutes;