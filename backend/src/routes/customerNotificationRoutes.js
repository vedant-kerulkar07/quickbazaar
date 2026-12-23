import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { getMyCustomerNotifications } from "../controllers/customerNotificationController.js";

const customerNotificationRoutes = express.Router();

customerNotificationRoutes.use(protect, authorizeRoles("customer"));
customerNotificationRoutes.get("/", getMyCustomerNotifications);

export default customerNotificationRoutes;
