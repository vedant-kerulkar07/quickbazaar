import {
    createOwnerShopService,
    getMyShopsService,
    getMyShopDetailsService,
    updateMyShopService
} from "../services/ownerShopService.js";

// ======================================
// HANDLE ERRORS
// ======================================
const handleError = (res, error, action) => {
    if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
            success: false,
            message: action === "Create Shop"
                ? "A shop with this slug already exists. Please try again."
                : "Shop slug already exists"
        });
    }

    if (error.statusCode) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message
        });
    }

    console.error(`${action} Error:`, error);

    const messages = {
        "Create Shop": "Failed to create shop",
        "Get My Shops": "Failed to fetch your shops",
        "Get My Shop Details": "Failed to fetch shop details",
        "Update My Shop": "Failed to update shop details"
    };

    return res.status(500).json({
        success: false,
        message: messages[action] || "Internal server error"
    });
};

// ======================================
// CREATE SHOP
// ======================================
export const createOwnerShop = async (req, res) => {
    try {
        const result = await createOwnerShopService(
            req.user.user_id,
            req.body
        );

        return res.status(201).json({
            success: true,
            message: "Shop created successfully. Waiting for admin approval.",
            ...result
        });

    } catch (error) {
        return handleError(res, error, "Create Shop");
    }
};

// ======================================
// GET MY SHOPS
// ======================================
export const getMyShops = async (req, res) => {
    try {
        const shops = await getMyShopsService(
            req.user.user_id
        );

        return res.status(200).json({
            success: true,
            message: "Your shops fetched successfully",
            count: shops.length,
            shops
        });

    } catch (error) {
        return handleError(res, error, "Get My Shops");
    }
};

// ======================================
// GET MY SHOP DETAILS
// ======================================
export const getMyShopDetails = async (req, res) => {
    try {
        const shop = await getMyShopDetailsService(
            req.params.id,
            req.user.user_id
        );

        return res.status(200).json({
            success: true,
            message: "Shop details fetched successfully",
            shop
        });

    } catch (error) {
        return handleError(res, error, "Get My Shop Details");
    }
};

// ======================================
// UPDATE MY SHOP
// ======================================
export const updateMyShop = async (req, res) => {
    try {
        const result = await updateMyShopService(
            req.params.id,
            req.user.user_id,
            req.body
        );

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        return handleError(res, error, "Update My Shop");
    }
};