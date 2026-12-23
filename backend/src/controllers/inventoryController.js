
import {
    getLowStockProductsService,
    getOutOfStockProductsService,
    getInventorySummaryService,
    adjustProductStockService
} from "../services/inventoryService.js";

const clientErrors = {
    INVALID_SHOP_OWNER_ID: "Invalid shop owner.",
    INVALID_PRODUCT_ID: "Invalid product.",
    INVALID_STOCK_THRESHOLD: "Stock threshold must be between 1 and 100000.",
    INVALID_STOCK_ADJUSTMENT: "Stock adjustment must be a non-zero whole number up to 100000.",
    PRODUCT_NOT_FOUND_OR_INSUFFICIENT_STOCK: "Product not found or stock cannot be reduced below zero."
};

const handleInventoryError = (res, error) => {
    const message = clientErrors[error.message];
    if (message) {
        return res.status(400).json({ success: false, message });
    }
    console.error("Shop Owner inventory request error:", error);
    return res.status(500).json({
        success: false,
        message: "Unable to complete the inventory request."
    });
};

// ======================================
// GET LOW STOCK PRODUCTS
// ======================================
export const getLowStockProducts = async (req, res) => {
    try {
        const shopOwnerId = req.user.user_id;
        const threshold = req.query.threshold ?? 5;

        const products = await getLowStockProductsService({
            shopOwnerId,
            threshold
        });

        return res.status(200).json({
            success: true,
            message: "Low stock products fetched successfully",
            data: products
        });
    } catch (error) {
        return handleInventoryError(res, error);
    }
};

// ======================================
// GET OUT OF STOCK PRODUCTS
// ======================================
export const getOutOfStockProducts = async (req, res) => {
    try {
        const shopOwnerId = req.user.user_id;

        const products = await getOutOfStockProductsService(
            shopOwnerId
        );

        return res.status(200).json({
            success: true,
            message: "Out of stock products fetched successfully",
            data: products
        });
    } catch (error) {
        return handleInventoryError(res, error);
    }
};

// ======================================
// GET INVENTORY SUMMARY
// ======================================
export const getInventorySummary = async (req, res) => {
    try {
        const shopOwnerId = req.user.user_id;
        const threshold = req.query.threshold ?? 5;

        const summary = await getInventorySummaryService({
            shopOwnerId,
            threshold
        });

        return res.status(200).json({
            success: true,
            message: "Inventory summary fetched successfully",
            data: summary
        });
    } catch (error) {
        return handleInventoryError(res, error);
    }
};

// ======================================
// ADJUST PRODUCT STOCK
// ======================================
export const adjustProductStock = async (req, res) => {
    try {
        const shopOwnerId = req.user.user_id;
        const { productId } = req.params;
        const { quantityChange } = req.body;

        const result = await adjustProductStockService({
            productId,
            shopOwnerId,
            quantityChange
        });

        return res.status(200).json({
            success: true,
            message: result.message,
            data: result
        });
    } catch (error) {
        return handleInventoryError(res, error);
    }
};
