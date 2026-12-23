
import express from "express";

import {
    runAutomaticDeliveryAssignment
} from "../controllers/deliveryAssignmentController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const deliveryAssignmentRoutes = express.Router();

// ======================================
// RUN AUTOMATIC DELIVERY ASSIGNMENT
// ADMIN ONLY
// ======================================
deliveryAssignmentRoutes.post(
    "/run",
    protect,
    authorizeRoles("admin"),
    runAutomaticDeliveryAssignment
);

export default deliveryAssignmentRoutes;
