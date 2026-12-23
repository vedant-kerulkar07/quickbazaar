import {
    getShopsService,
    getShopDetailsService,
    changeShopStatusService,
    createAdminShopService,
    updateAdminShopService,
    assignShopOwnerService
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

    const messages = {
        "Get Shops": "Failed to fetch shops.",
        "Get Shop Details": "Failed to fetch shop details.",
        "Change Shop Status": "Failed to update shop status.",
        "Create Shop": "Failed to create shop.",
        "Update Shop": "Failed to update shop information.",
        "Assign Shop Owner": "Failed to assign Shop Owner."
    };

    return res.status(500).json({
        success: false,
        message: messages[action] || "Unable to complete the shop request."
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

export const createAdminShop = async (req, res) => {
    try {
        const shop = await createAdminShopService(req.body);
        return res.status(201).json({
            success: true,
            message: "Shop created and assigned successfully.",
            shop
        });
    } catch (error) {
        return handleError(res, error, "Create Shop");
    }
};

export const updateAdminShop = async (req, res) => {
    try {
        const shop = await updateAdminShopService(
            req.params.id,
            req.body
        );
        return res.status(200).json({
            success: true,
            message: "Shop information updated successfully.",
            shop
        });
    } catch (error) {
        return handleError(res, error, "Update Shop");
    }
};

export const changeShopOwner = async (req, res) => {
    try {
        const shop = await assignShopOwnerService(
            req.params.id,
            req.body?.shop_owner_id
        );
        return res.status(200).json({
            success: true,
            message: "Shop Owner assignment updated successfully.",
            shop
        });
    } catch (error) {
        return handleError(res, error, "Assign Shop Owner");
    }
};