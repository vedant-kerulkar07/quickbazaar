
import express from "express";

import {
    createMyProduct,
    getMyProducts,
    getMyProductDetails,
    updateMyProduct,
    updateMyProductStock,
    changeMyProductStatus,
    deleteMyProduct,
    uploadMyProductImage
} from "../controllers/ownerProductController.js";

import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import multer from "multer";
import path from "node:path";
import { rateLimit } from "express-rate-limit";

const ownerProductRoutes = express.Router();

// All routes require shop owner authentication
ownerProductRoutes.use(protect, authorizeRoles("shop_owner"));
const productImageUpload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
        fields: 1,
        parts: 2,
        fieldSize: 1024
    },
    fileFilter: (req, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase();
        const allowed = {
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".jfif": "image/jpeg",
            ".png": "image/png",
            ".webp": "image/webp"
        };
        if (allowed[extension] !== file.mimetype) {
            return callback(new Error("Only JPEG/JFIF, PNG or WebP images are accepted."));
        }
        return callback(null, true);
    }
});
const productImageLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false
});

const parseProductImage = (req, res, next) => {
    productImageUpload.single("image")(req, res, (error) => {
        if (!error) return next();
        const tooLarge = error.code === "LIMIT_FILE_SIZE";
        return res.status(tooLarge ? 413 : 400).json({
            success: false,
            message: tooLarge
                ? "Product images must be 5 MB or smaller."
                : error.message || "Invalid product image upload."
        });
    });
};

// ======================================
// PRODUCT MANAGEMENT ROUTES
// ======================================

ownerProductRoutes.post(
    "/upload-image",
    productImageLimit,
    parseProductImage,
    uploadMyProductImage
);

// Create product
ownerProductRoutes.post("/", createMyProduct);

// Get all products belonging to logged-in owner
ownerProductRoutes.get("/", getMyProducts);

// Get single product
ownerProductRoutes.get("/:productId", getMyProductDetails);

// Update product
ownerProductRoutes.put("/:productId", updateMyProduct);

// Update product stock
ownerProductRoutes.patch("/:productId/stock", updateMyProductStock);

// Change product status
ownerProductRoutes.patch("/:productId/status", changeMyProductStatus);

// Delete product
ownerProductRoutes.delete("/:productId", deleteMyProduct);

export default ownerProductRoutes;
