
import {
    createCustomerOrderService
} from "../services/orderService.js";

// ======================================
// CREATE CUSTOMER ORDER
// ======================================
export const createCustomerOrder = async (req, res) => {
    try {
        const order = await createCustomerOrderService(
            req.user.user_id,
            req.body
        );

        return res.status(201).json({
            success: true,
            message: "Order placed successfully",
            data: order
        });
    } catch (error) {
        console.error("Create customer order error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Failed to place order. Please try again."
        });
    }
};
