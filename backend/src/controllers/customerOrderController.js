
import {
    getCustomerOrderHistoryService,
    getCustomerOrderDetailsService,
    cancelCustomerOrderService
} from "../services/customerOrderService.js";

// ======================================
// GET CUSTOMER ORDER HISTORY
// ======================================
export const getMyOrders = async (req, res) => {
    try {
        const result = await getCustomerOrderHistoryService(
            req.user.user_id,
            req.query
        );

        return res.status(200).json({
            success: true,
            message: "Order history fetched successfully",
            data: result.orders,
            pagination: result.pagination
        });
    } catch (error) {
        console.error("Get customer orders error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || "Failed to fetch order history"
        });
    }
};

// ======================================
// GET CUSTOMER ORDER DETAILS
// ======================================
export const getMyOrderDetails = async (req, res) => {
    try {
        const order = await getCustomerOrderDetailsService(
            req.user.user_id,
            req.params.orderId
        );

        return res.status(200).json({
            success: true,
            message: "Order details fetched successfully",
            data: order
        });
    } catch (error) {
        console.error("Get customer order details error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || "Failed to fetch order details"
        });
    }
};

// ======================================
// CANCEL CUSTOMER ORDER
// ======================================
export const cancelMyOrder = async (req, res) => {
    try {
        const result = await cancelCustomerOrderService(
            req.user.user_id,
            req.params.orderId,
            req.body?.reason
        );

        let message = "Order cancelled successfully";

        if (result.refund?.refundStatus === "pending") {
            message =
                "Order cancelled successfully. Refund is pending.";
        } else if (result.refund?.refundStatus === "processed") {
            message =
                "Order cancelled and refund processed successfully.";
        } else if (result.refund?.refundStatus === "failed") {
            message =
                "Order cancelled, but refund failed and requires review.";
        }

        return res.status(200).json({
            success: true,
            message,
            data: result
        });
    } catch (error) {
        console.error("Cancel customer order error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || "Failed to cancel order"
        });
    }
};
