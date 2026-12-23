import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import {
    getMyRefunds,
    getMyRefundDetails
} from "../controllers/customerRefundController.js";

const customerRefundRoutes = express.Router();

customerRefundRoutes.use(protect, authorizeRoles("customer"));
customerRefundRoutes.get("/", getMyRefunds);
customerRefundRoutes.get("/:refundId", getMyRefundDetails);

export default customerRefundRoutes;
