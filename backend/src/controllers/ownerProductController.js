
import {
    createOwnerProductService,
    listOwnerProductsService,
    getOwnerProductDetailsService,
    updateOwnerProductService,
    updateOwnerProductStockService,
    changeOwnerProductStatusService,
    deleteOwnerProductService
} from "../services/productService.js";
import { getMyShopDetailsService } from "../services/ownerShopService.js";
import {
    isCloudinaryConfigured,
    uploadProductImageToCloudinary
} from "../services/cloudinaryProductImageService.js";
import { detectProductImageType } from "../utils/productImage.js";

// ======================================
// ERROR RESPONSE HELPER
// ======================================
const handleError = (res, error) => {
    console.error("Product Controller Error:", error);

    return res.status(error.statusCode || 500).json({
        success: false,
        message: error.statusCode
            ? error.message
            : "Something went wrong. Please try again."
    });
};

// ======================================
// CREATE PRODUCT
// ======================================
export const createMyProduct = async (req, res) => {
    try {
        const productId = await createOwnerProductService(
            req.user.user_id,
            req.body
        );

        return res.status(201).json({
            success: true,
            message: "Product created successfully.",
            product_id: productId
        });
    } catch (error) {
        return handleError(res, error);
    }
};

export const uploadMyProductImage = async (req, res) => {
    try {
        const shopId = Number(req.body?.shop_id);
        if (!req.file || !Number.isSafeInteger(shopId) || shopId < 1) {
            return res.status(400).json({
                success: false,
                message: "A shop and product image are required."
            });
        }

        await getMyShopDetailsService(shopId, req.user.user_id);

        const buffer = req.file.buffer;
        const imageType = detectProductImageType(buffer);
        if (!imageType) {
            return res.status(400).json({
                success: false,
                message: "Only valid JPEG, PNG or WebP images are accepted."
            });
        }

        if (req.file.mimetype !== imageType.mimeType) {
            return res.status(400).json({
                success: false,
                message: "Image file type does not match its contents."
            });
        }

        if (!isCloudinaryConfigured()) {
            return res.status(503).json({
                success: false,
                message: "Image uploads are temporarily unavailable."
            });
        }

        let imageUrl;
        try {
            imageUrl = await uploadProductImageToCloudinary(buffer);
        } catch {
            console.error("Product image upload failed.");
            return res.status(502).json({
                success: false,
                message: "Unable to upload product image."
            });
        }

        return res.status(201).json({
            success: true,
            data: {
                image_url: imageUrl
            }
        });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }
        console.error("Product image upload error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to upload product image."
        });
    }
};

// ======================================
// GET ALL OWNER PRODUCTS
// ======================================
export const getMyProducts = async (req, res) => {
    try {
        const result = await listOwnerProductsService(
            req.user.user_id,
            req.query
        );

        return res.status(200).json({
            success: true,
            message: "Products fetched successfully.",
            data: result
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// ======================================
// GET SINGLE PRODUCT
// ======================================
export const getMyProductDetails = async (req, res) => {
    try {
        const product = await getOwnerProductDetailsService(
            req.params.productId,
            req.user.user_id
        );

        return res.status(200).json({
            success: true,
            message: "Product fetched successfully.",
            data: product
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// ======================================
// UPDATE PRODUCT
// ======================================
export const updateMyProduct = async (req, res) => {
    try {
        const result = await updateOwnerProductService(
            req.params.productId,
            req.user.user_id,
            req.body
        );

        return res.status(200).json({
            success: true,
            message: result.correction_resubmitted
                ? "Product corrections submitted for verification."
                : result.verification_restarted
                    ? "Product updated and queued for re-verification."
                    : "Product updated successfully.",
            data: result
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// ======================================
// UPDATE PRODUCT STOCK
// ======================================
export const updateMyProductStock = async (req, res) => {
    try {
        const result = await updateOwnerProductStockService(
            req.params.productId,
            req.user.user_id,
            req.body.stock_quantity
        );

        return res.status(200).json({
            success: true,
            message: "Product stock updated successfully.",
            data: result
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// ======================================
// CHANGE PRODUCT STATUS
// ======================================
export const changeMyProductStatus = async (req, res) => {
    try {
        const result = await changeOwnerProductStatusService(
            req.params.productId,
            req.user.user_id,
            req.body.status
        );

        return res.status(200).json({
            success: true,
            message: "Product status updated successfully.",
            data: result
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// ======================================
// DELETE PRODUCT
// ======================================
export const deleteMyProduct = async (req, res) => {
    try {
        await deleteOwnerProductService(
            req.params.productId,
            req.user.user_id
        );

        return res.status(200).json({
            success: true,
            message: "Product deleted successfully."
        });
    } catch (error) {
        return handleError(res, error);
    }
};
