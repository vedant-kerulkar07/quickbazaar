import {
    deactivateShopDeliveryCoverageService,
    getShopDeliveryCoverageService,
    saveShopDeliveryCoverageService
} from "../services/shopDeliveryCoverageService.js";

const handleError = (res, error, action) => {
    if (error.statusCode) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message
        });
    }

    console.error(`${action} error:`, error);
    return res.status(500).json({
        success: false,
        message: "Unable to complete the shop delivery coverage request."
    });
};

export const getAdminShopDeliveryCoverage = async (req, res) => {
    try {
        const data = await getShopDeliveryCoverageService(
            req.params.id
        );
        return res.status(200).json({
            success: true,
            message: "Shop delivery coverage fetched successfully.",
            data
        });
    } catch (error) {
        return handleError(res, error, "Get shop delivery coverage");
    }
};

export const saveAdminShopDeliveryCoverage = async (req, res) => {
    try {
        const data = await saveShopDeliveryCoverageService(
            req.params.id,
            req.body
        );
        return res.status(200).json({
            success: true,
            message: "Shop delivery coverage saved successfully.",
            data
        });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            error.statusCode = 409;
            error.message = "Duplicate shop delivery coverage data.";
        }
        return handleError(res, error, "Save shop delivery coverage");
    }
};

export const deactivateAdminShopDeliveryCoverage = async (req, res) => {
    try {
        const data = await deactivateShopDeliveryCoverageService(
            req.params.id
        );
        return res.status(200).json({
            success: true,
            message: data.configured
                ? "Shop delivery coverage deactivated successfully."
                : "Shop has no configured delivery coverage.",
            data
        });
    } catch (error) {
        return handleError(res, error, "Deactivate shop delivery coverage");
    }
};
