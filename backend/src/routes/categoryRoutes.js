
import express from "express";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

import {
    addCategory,
    getCategories,
    getCategoryDetails,
    editCategory,
    changeCategoryStatus,
    removeCategory
} from "../controllers/categoryController.js";

const categoryRoutes = express.Router();

// Public category listing can be added separately later.
// These management routes are admin-only.
categoryRoutes.use(protect, authorizeRoles("admin"));

categoryRoutes.post("/", addCategory);

categoryRoutes.get("/", getCategories);

categoryRoutes.get("/:id", getCategoryDetails);

categoryRoutes.put("/:id", editCategory);

categoryRoutes.patch("/:id/status", changeCategoryStatus);

categoryRoutes.delete("/:id", removeCategory);

export default categoryRoutes;
