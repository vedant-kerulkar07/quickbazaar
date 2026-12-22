
import {
    createOwnerProductService,
    listOwnerProductsService,
    getOwnerProductDetailsService,
    updateOwnerProductService,
    updateOwnerProductStockService,
    changeOwnerProductStatusService,
    deleteOwnerProductService
} from "../services/productService.js";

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
            message: "Product updated successfully.",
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
