import {
    getCustomerRefundHistoryService,
    getCustomerRefundDetailsService
} from "../services/customerRefundService.js";

export const getMyRefunds = async (req, res) => {
    try {
        const result = await getCustomerRefundHistoryService(
            req.user.user_id,
            req.query
        );

        return res.status(200).json({
            success: true,
            message: "Refund history fetched successfully",
            count: result.refunds.length,
            refunds: result.refunds,
            pagination: result.pagination
        });
    } catch (error) {
        console.error("Get customer refund history error:", error);
        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Failed to fetch refund history"
        });
    }
};

export const getMyRefundDetails = async (req, res) => {
    try {
        const refund = await getCustomerRefundDetailsService(
            req.user.user_id,
            req.params.refundId
        );

        return res.status(200).json({
            success: true,
            message: "Refund details fetched successfully",
            refund
        });
    } catch (error) {
        console.error("Get customer refund details error:", error);
        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Failed to fetch refund details"
        });
    }
};
