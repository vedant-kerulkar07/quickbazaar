
import {
    getLowStockProductsService,
    getOutOfStockProductsService,
    getInventorySummaryService,
    adjustProductStockService
} from "../services/inventoryService.js";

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
        return res.status(400).json({
            success: false,
            message: error.message
        });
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
        return res.status(400).json({
            success: false,
            message: error.message
        });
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
        return res.status(400).json({
            success: false,
            message: error.message
        });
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
        const statusCode =
            error.message ===
            "PRODUCT_NOT_FOUND_OR_INSUFFICIENT_STOCK"
                ? 400
                : 400;

        return res.status(statusCode).json({
            success: false,
            message: error.message
        });
    }
};
