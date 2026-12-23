import express from "express";
import { getMyNotifications } from "../controllers/ownerNotificationController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const ownerNotificationRoutes = express.Router();

ownerNotificationRoutes.use(protect, authorizeRoles("shop_owner"));
ownerNotificationRoutes.get("/", getMyNotifications);

export default ownerNotificationRoutes;
