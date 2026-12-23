import express from "express";
import { getMyDashboardSummary } from "../controllers/ownerDashboardController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const ownerDashboardRoutes = express.Router();

ownerDashboardRoutes.use(protect, authorizeRoles("shop_owner"));
ownerDashboardRoutes.get("/summary", getMyDashboardSummary);

export default ownerDashboardRoutes;
