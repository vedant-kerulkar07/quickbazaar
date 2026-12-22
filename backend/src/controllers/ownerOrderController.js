
import {
    getOwnerOrdersService,
    getOwnerOrderDetailsService,
    updateOwnerOrderStatusService
} from "../services/ownerOrderService.js";

// ======================================
// GET OWNER ORDERS
// ======================================
export const getMyOrders = async (req, res) => {
    try {
        const result = await getOwnerOrdersService(
            req.user.user_id,
            req.query
        );

        return res.status(200).json({
            success: true,
            message: "Orders fetched successfully",
            data: result.orders,
            pagination: result.pagination
        });

    } catch (error) {
        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

// ======================================
// GET OWNER ORDER DETAILS
// ======================================
export const getMyOrderDetails = async (req, res) => {
    try {
        const order = await getOwnerOrderDetailsService(
            req.user.user_id,
            req.params.orderId
        );

        return res.status(200).json({
            success: true,
            message: "Order details fetched successfully",
            data: order
        });

    } catch (error) {
        const statusCode =
            error.message === "Order not found" ? 404 : 400;

        return res.status(statusCode).json({
            success: false,
            message: error.message
        });
    }
};

// ======================================
// UPDATE OWNER ORDER STATUS
// ======================================
export const updateMyOrderStatus = async (req, res) => {
    try {
        const { status } = req.body;

        const result = await updateOwnerOrderStatusService(
            req.user.user_id,
            req.params.orderId,
            status
        );

        return res.status(200).json({
            success: true,
            message: "Order status updated successfully",
            data: result
        });

    } catch (error) {
        const statusCode =
            error.message === "Order not found" ? 404 : 400;

        return res.status(statusCode).json({
            success: false,
            message: error.message
        });
    }
};
