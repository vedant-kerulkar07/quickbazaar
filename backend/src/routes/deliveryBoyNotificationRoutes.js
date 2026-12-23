import express from "express";
import { getMyDeliveryNotifications } from "../controllers/deliveryBoyNotificationController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const deliveryBoyNotificationRoutes = express.Router();

deliveryBoyNotificationRoutes.use(protect, authorizeRoles("delivery_boy"));
deliveryBoyNotificationRoutes.get("/", getMyDeliveryNotifications);

export default deliveryBoyNotificationRoutes;
