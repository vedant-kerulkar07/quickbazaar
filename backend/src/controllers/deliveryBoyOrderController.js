
import {
    getDeliveryBoyAssignedOrdersService,
    getDeliveryBoyOrderDetailsService,
    acceptDeliveryBoyOrderService,
    markDeliveryOrderAsPickedUpService,
    markDeliveryOrderAsInTransitService,
    markDeliveryOrderAsDeliveredService,
    markDeliveryOrderAsFailedService,
    rejectDeliveryBoyOrderService
} from "../services/deliveryBoyOrderService.js";

export const rejectMyAssignedOrder = async (req, res) => {
    try {
        await rejectDeliveryBoyOrderService(
            req.user.user_id,
            req.params.orderId,
            req.body?.reason
        );
        return res.status(200).json({
            success: true,
            message: "Delivery assignment rejected and released."
        });
    } catch (error) {
        const statusCode =
            error.message === "INVALID_ORDER_ID" ||
            error.message === "REJECTION_REASON_TOO_LONG"
                ? 400
                : error.message === "ORDER_NOT_FOUND"
                    ? 404
                    : error.message === "ORDER_NOT_ASSIGNED_TO_YOU"
                        ? 403
                        : error.message === "ORDER_CANNOT_BE_REJECTED"
                            ? 409
                            : 500;
        return res.status(statusCode).json({
            success: false,
            message: error.message || "Failed to reject delivery assignment"
        });
    }
};

// ======================================
// GET MY ASSIGNED ORDERS
// ======================================
export const getMyAssignedOrders = async (req, res) => {
    try {
        const result = await getDeliveryBoyAssignedOrdersService(
            req.user.user_id
        );

        return res.status(200).json({
            success: true,
            message: "Assigned orders fetched successfully",
            data: result
        });

    } catch (error) {
        console.error("Get assigned orders error:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Failed to fetch assigned orders"
        });
    }
};

// ======================================
// GET MY ORDER DETAILS
// ======================================
export const getMyAssignedOrderDetails = async (req, res) => {
    try {
        const result = await getDeliveryBoyOrderDetailsService(
            req.user.user_id,
            req.params.orderId
        );

        return res.status(200).json({
            success: true,
            message: "Order details fetched successfully",
            data: result
        });

    } catch (error) {
        console.error("Get order details error:", error);

        const statusCode =
            error.message === "ORDER_NOT_FOUND"
                ? 404
                : error.message === "INVALID_ORDER_ID"
                    ? 400
                    : 500;

        return res.status(statusCode).json({
            success: false,
            message: error.message || "Failed to fetch order details"
        });
    }
};

// ======================================
// ACCEPT MY ASSIGNED ORDER
// ======================================
export const acceptMyAssignedOrder = async (req, res) => {
    try {
        await acceptDeliveryBoyOrderService(
            req.user.user_id,
            req.params.orderId
        );

        return res.status(200).json({
            success: true,
            message: "Delivery order accepted successfully"
        });

    } catch (error) {
        console.error("Accept delivery order error:", error);

        let statusCode = 500;

        if (error.message === "INVALID_ORDER_ID") {
            statusCode = 400;
        } else if (error.message === "ORDER_NOT_FOUND") {
            statusCode = 404;
        } else if (error.message === "ORDER_NOT_ASSIGNED_TO_YOU") {
            statusCode = 403;
        } else if (
            error.message === "ORDER_CANNOT_BE_ACCEPTED" ||
            error.message === "ORDER_ACCEPT_FAILED" ||
            error.message === "ORDER_ALREADY_FINAL"
        ) {
            statusCode = 409;
        }

        return res.status(statusCode).json({
            success: false,
            message: error.message || "Failed to accept delivery order"
        });
    }
};

// ======================================
// MARK MY ORDER AS PICKED UP
// ======================================
export const markMyOrderAsPickedUp = async (req, res) => {
    try {
        await markDeliveryOrderAsPickedUpService(
            req.user.user_id,
            req.params.orderId
        );

        return res.status(200).json({
            success: true,
            message: "Order marked as picked up successfully"
        });

    } catch (error) {
        console.error("Mark order as picked up error:", error);

        let statusCode = 500;

        if (error.message === "INVALID_ORDER_ID") {
            statusCode = 400;
        } else if (error.message === "ORDER_NOT_FOUND") {
            statusCode = 404;
        } else if (error.message === "ORDER_NOT_ASSIGNED_TO_YOU") {
            statusCode = 403;
        } else if (
            error.message === "ORDER_NOT_ACCEPTED" ||
            error.message === "ORDER_NOT_READY_FOR_PICKUP" ||
            error.message === "PICKUP_UPDATE_FAILED"
        ) {
            statusCode = 409;
        }

        return res.status(statusCode).json({
            success: false,
            message: error.message || "Failed to mark order as picked up"
        });
    }
};

// ======================================
// MARK MY ORDER AS IN TRANSIT
// ======================================
export const markMyOrderAsInTransit = async (req, res) => {
    try {
        await markDeliveryOrderAsInTransitService(
            req.user.user_id,
            req.params.orderId
        );

        return res.status(200).json({
            success: true,
            message: "Order marked as in transit successfully"
        });

    } catch (error) {
        console.error("Mark order as in transit error:", error);

        let statusCode = 500;

        if (error.message === "INVALID_ORDER_ID") {
            statusCode = 400;
        } else if (error.message === "ORDER_NOT_FOUND") {
            statusCode = 404;
        } else if (error.message === "ORDER_NOT_ASSIGNED_TO_YOU") {
            statusCode = 403;
        } else if (
            error.message === "ORDER_NOT_PICKED_UP" ||
            error.message === "TRANSIT_UPDATE_FAILED"
        ) {
            statusCode = 409;
        }

        return res.status(statusCode).json({
            success: false,
            message: error.message || "Failed to mark order as in transit"
        });
    }
};

// ======================================
// MARK MY ORDER AS DELIVERED
// ======================================
export const markMyOrderAsDelivered = async (req, res) => {
    try {
        await markDeliveryOrderAsDeliveredService(
            req.user.user_id,
            req.params.orderId
        );

        return res.status(200).json({
            success: true,
            message: "Order delivered successfully"
        });

    } catch (error) {
        console.error("Mark order as delivered error:", error);

        let statusCode = 500;

        if (error.message === "INVALID_ORDER_ID") {
            statusCode = 400;
        } else if (error.message === "ORDER_NOT_FOUND") {
            statusCode = 404;
        } else if (error.message === "ORDER_NOT_ASSIGNED_TO_YOU") {
            statusCode = 403;
        } else if (
            error.message === "ORDER_NOT_IN_TRANSIT" ||
            error.message === "DELIVERY_UPDATE_FAILED"
        ) {
            statusCode = 409;
        }

        return res.status(statusCode).json({
            success: false,
            message: error.message || "Failed to mark order as delivered"
        });
    }
};

// ======================================
// MARK MY ORDER AS FAILED
// ======================================
export const markMyOrderAsFailed = async (req, res) => {
    try {
        await markDeliveryOrderAsFailedService(
            req.user.user_id,
            req.params.orderId,
            req.body.failure_reason
        );

        return res.status(200).json({
            success: true,
            message: "Delivery marked as failed successfully"
        });

    } catch (error) {
        console.error("Mark order as failed error:", error);

        let statusCode = 500;

        if (
            error.message === "INVALID_ORDER_ID" ||
            error.message === "FAILURE_REASON_REQUIRED" ||
            error.message === "FAILURE_REASON_TOO_LONG"
        ) {
            statusCode = 400;
        } else if (error.message === "ORDER_NOT_FOUND") {
            statusCode = 404;
        } else if (error.message === "ORDER_NOT_ASSIGNED_TO_YOU") {
            statusCode = 403;
        } else if (
            error.message === "ORDER_NOT_IN_TRANSIT" ||
            error.message === "DELIVERY_FAILURE_UPDATE_FAILED"
        ) {
            statusCode = 409;
        }

        return res.status(statusCode).json({
            success: false,
            message: error.message || "Failed to mark delivery as failed"
        });
    }
};
