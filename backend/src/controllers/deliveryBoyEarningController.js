
import {
    getDeliveryBoyEarningsSummaryService,
    getDeliveryBoyEarningsHistoryService,
    getDeliveryBoyEarningDetailsService,
    getAllDeliveryBoysEarningsService,
    getAdminDeliveryBoyEarningsService
} from "../services/deliveryBoyEarningService.js";

// ======================================
// GET MY EARNINGS SUMMARY
// DELIVERY BOY
// ======================================
export const getMyEarningsSummary = async (req, res) => {
    try {
        const deliveryBoyId = req.user.user_id;

        const earnings =
            await getDeliveryBoyEarningsSummaryService(
                deliveryBoyId,
                req.query
            );

        return res.status(200).json({
            success: true,
            message: "Earnings summary fetched successfully",
            data: earnings
        });

    } catch (error) {
        console.error("GET MY EARNINGS SUMMARY ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch earnings summary"
        });
    }
};

// ======================================
// GET MY EARNINGS HISTORY
// DELIVERY BOY
// ======================================
export const getMyEarningsHistory = async (req, res) => {
    try {
        const deliveryBoyId = req.user.user_id;

        const earnings =
            await getDeliveryBoyEarningsHistoryService(
                deliveryBoyId,
                req.query
            );

        return res.status(200).json({
            success: true,
            message: "Earnings history fetched successfully",
            data: earnings
        });

    } catch (error) {
        console.error("GET MY EARNINGS HISTORY ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch earnings history"
        });
    }
};

// ======================================
// GET SINGLE EARNING DETAILS
// DELIVERY BOY
// ======================================
export const getMyEarningDetails = async (req, res) => {
    try {
        const deliveryBoyId = req.user.user_id;
        const { earningId } = req.params;

        const earning =
            await getDeliveryBoyEarningDetailsService(
                deliveryBoyId,
                earningId
            );

        return res.status(200).json({
            success: true,
            message: "Earning details fetched successfully",
            data: earning
        });

    } catch (error) {
        console.error("GET MY EARNING DETAILS ERROR:", error);

        const statusCode =
            error.message === "INVALID_DELIVERY_BOY_ID" ||
            error.message === "INVALID_EARNING_ID"
                ? 400
                : error.message === "EARNING_NOT_FOUND"
                    ? 404
                    : 500;

        return res.status(statusCode).json({
            success: false,
            message:
                statusCode === 404
                    ? "Earning not found"
                    : statusCode === 400
                        ? "Invalid earning details"
                        : "Failed to fetch earning details"
        });
    }
};

// ======================================
// GET ALL DELIVERY BOYS EARNINGS
// ADMIN
// ======================================
export const getAllDeliveryBoysEarningsController = async (
    req,
    res
) => {
    try {
        const earnings =
            await getAllDeliveryBoysEarningsService();

        return res.status(200).json({
            success: true,
            message: "Delivery boys earnings fetched successfully",
            data: earnings
        });

    } catch (error) {
        console.error("GET ALL DELIVERY BOYS EARNINGS ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch delivery boys earnings"
        });
    }
};

// ======================================
// GET SINGLE DELIVERY BOY EARNINGS
// ADMIN
// ======================================
export const getAdminDeliveryBoyEarningsController = async (
    req,
    res
) => {
    try {
        const { deliveryBoyId } = req.params;

        const earnings =
            await getAdminDeliveryBoyEarningsService(
                deliveryBoyId
            );

        return res.status(200).json({
            success: true,
            message: "Delivery boy earnings fetched successfully",
            data: earnings
        });

    } catch (error) {
        console.error("GET ADMIN DELIVERY BOY EARNINGS ERROR:", error);

        const statusCode =
            error.message === "INVALID_DELIVERY_BOY_ID"
                ? 400
                : error.message === "DELIVERY_BOY_NOT_FOUND"
                    ? 404
                    : 500;

        return res.status(statusCode).json({
            success: false,
            message:
                statusCode === 404
                    ? "Delivery boy not found"
                    : statusCode === 400
                        ? "Invalid delivery boy ID"
                        : "Failed to fetch delivery boy earnings"
        });
    }
};
