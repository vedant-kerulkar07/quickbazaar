
import {
    getOwnerOrdersService,
    getOwnerOrderDetailsService,
    updateOwnerOrderStatusService
} from "../services/ownerOrderService.js";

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
        message: "Unable to complete the order request."
    });
};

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
        return handleError(res, error, "Get owner orders");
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
        return handleError(res, error, "Get owner order details");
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
        return handleError(res, error, "Update owner order status");
    }
};
