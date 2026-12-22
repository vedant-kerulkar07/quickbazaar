import {
    getShopsService,
    getShopDetailsService,
    changeShopStatusService
} from "../services/shopService.js";

// ======================================
// HANDLE ERRORS
// ======================================
const handleError = (res, error, action) => {
    if (error.statusCode) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message
        });
    }

    console.error(`${action} Error:`, error);

    return res.status(500).json({
        success: false,
        message: action === "Get Shops"
            ? "Failed to fetch shops"
            : action === "Get Shop Details"
                ? "Failed to fetch shop details"
                : "Failed to update shop status"
    });
};

// ======================================
// GET ALL SHOPS
// ======================================
export const getShops = async (req, res) => {
    try {
        const result = await getShopsService(req.query);

        return res.status(200).json({
            success: true,
            message: "Shops fetched successfully",
            ...result
        });

    } catch (error) {
        return handleError(res, error, "Get Shops");
    }
};

// ======================================
// GET SHOP DETAILS
// ======================================
export const getShopDetails = async (req, res) => {
    try {
        const shop = await getShopDetailsService(
            req.params.id
        );

        return res.status(200).json({
            success: true,
            message: "Shop details fetched successfully",
            shop
        });

    } catch (error) {
        return handleError(res, error, "Get Shop Details");
    }
};

// ======================================
// UPDATE SHOP STATUS
// ======================================
export const changeShopStatus = async (req, res) => {
    try {
        const result = await changeShopStatusService(
            req.params.id,
            req.body?.status
        );

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        return handleError(res, error, "Change Shop Status");
    }
};