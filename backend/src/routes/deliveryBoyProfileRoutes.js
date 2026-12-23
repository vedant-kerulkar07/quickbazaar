import express from "express";
import {
    getMyDeliveryPartnerProfile,
    updateMyDeliveryPartnerProfile
} from "../controllers/deliveryBoyProfileController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const deliveryBoyProfileRoutes = express.Router();

deliveryBoyProfileRoutes.use(protect, authorizeRoles("delivery_boy"));
deliveryBoyProfileRoutes.get("/", getMyDeliveryPartnerProfile);
deliveryBoyProfileRoutes.put("/", updateMyDeliveryPartnerProfile);

export default deliveryBoyProfileRoutes;
