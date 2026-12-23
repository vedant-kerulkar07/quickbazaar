
import express from "express";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

import {
    createOwnerShop,
    getMyShops,
    getMyShopDetails,
    updateMyShop
} from "../controllers/ownerShopController.js";
import { updateMyShopAvailability } from "../controllers/ownerAvailabilityController.js";
import { getMyBusinessHours, updateMyBusinessHours } from "../controllers/ownerBusinessHoursController.js";
import { changeMyShopHolidayStatus, createMyShopHoliday, deleteMyShopHoliday, getMyShopHolidays, updateMyShopHoliday } from "../controllers/ownerHolidayController.js";
import { changeMyDeliverySlotStatus, createMyDeliverySlot, deleteMyDeliverySlot, getMyDeliverySlots, updateMyDeliverySlot } from "../controllers/ownerDeliverySlotController.js";

const ownerShopRoutes = express.Router();

// ======================================
// SHOP OWNER AUTHORIZATION
// All routes require login and shop_owner role
// ======================================
ownerShopRoutes.use(
    protect,
    authorizeRoles("shop_owner")
);

// ======================================
// SHOP OWNER SHOP MANAGEMENT
// ======================================

// Create a new shop
ownerShopRoutes.post("/", createOwnerShop);

// Get all my shops
ownerShopRoutes.get("/my-shops", getMyShops);

// Get my shop details
ownerShopRoutes.get("/:id", getMyShopDetails);

ownerShopRoutes.put("/:id", updateMyShop);

ownerShopRoutes.patch(
    "/:id/availability",
    updateMyShopAvailability
);

// Shop business hours
ownerShopRoutes.get(
    "/:id/business-hours",
    getMyBusinessHours
);

ownerShopRoutes.put(
    "/:id/business-hours",
    updateMyBusinessHours
);

// ======================================
// SHOP HOLIDAY ROUTES
// ======================================

ownerShopRoutes.get(
    "/:id/holidays",
    getMyShopHolidays
);

ownerShopRoutes.post(
    "/:id/holidays",
    createMyShopHoliday
);

ownerShopRoutes.put(
    "/:id/holidays/:holidayId",
    updateMyShopHoliday
);

ownerShopRoutes.patch(
    "/:id/holidays/:holidayId/status",
    changeMyShopHolidayStatus
);

ownerShopRoutes.delete(
    "/:id/holidays/:holidayId",
    deleteMyShopHoliday
);

// ======================================
// DELIVERY SLOT ROUTES
// ======================================

ownerShopRoutes.get(
    "/:id/delivery-slots",
    getMyDeliverySlots
);

ownerShopRoutes.post(
    "/:id/delivery-slots",
    createMyDeliverySlot
);

ownerShopRoutes.put(
    "/:id/delivery-slots/:slotId",
    updateMyDeliverySlot
);

ownerShopRoutes.patch(
    "/:id/delivery-slots/:slotId/status",
    changeMyDeliverySlotStatus
);

ownerShopRoutes.delete(
    "/:id/delivery-slots/:slotId",
    deleteMyDeliverySlot
);
export default ownerShopRoutes;
