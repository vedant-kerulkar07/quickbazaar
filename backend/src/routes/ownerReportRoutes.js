import express from "express";
import { exportMyReports, getMyReports } from "../controllers/ownerReportController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const ownerReportRoutes = express.Router();

ownerReportRoutes.use(protect, authorizeRoles("shop_owner"));
ownerReportRoutes.get("/", getMyReports);
ownerReportRoutes.get("/export", exportMyReports);

export default ownerReportRoutes;
