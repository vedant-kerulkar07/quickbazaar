import express from "express";
import { getMyDeliveryHistory } from "../controllers/deliveryBoyHistoryController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const deliveryBoyHistoryRoutes = express.Router();

deliveryBoyHistoryRoutes.use(protect, authorizeRoles("delivery_boy"));
deliveryBoyHistoryRoutes.get("/", getMyDeliveryHistory);

export default deliveryBoyHistoryRoutes;
