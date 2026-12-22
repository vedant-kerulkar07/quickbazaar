
import {
    getCustomerDeliveryTrackingService,
    getCustomerDeliveryLocationHistoryService
} from "../services/customerDeliveryTrackingService.js";

// ======================================
// GET CUSTOMER DELIVERY TRACKING
// ======================================
export const getCustomerDeliveryTracking = async (req, res) => {
    try {
        const result = await getCustomerDeliveryTrackingService({
            customerId: req.user.user_id,
            shopOrderId: req.params.shopOrderId
        });

        return res.status(200).json({
            success: true,
            message: "Delivery tracking fetched successfully",
            data: result
        });

    } catch (error) {
        console.error(
            "Customer delivery tracking error:",
            error
        );

        if (
            error.message === "INVALID_CUSTOMER_ID" ||
            error.message === "INVALID_SHOP_ORDER_ID"
        ) {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        if (error.message === "ORDER_NOT_FOUND") {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to fetch delivery tracking"
        });
    }
};

// ======================================
// GET CUSTOMER DELIVERY LOCATION HISTORY
// ======================================
export const getCustomerDeliveryLocationHistory = async (
    req,
    res
) => {
    try {
        const result =
            await getCustomerDeliveryLocationHistoryService({
                customerId: req.user.user_id,
                shopOrderId: req.params.shopOrderId
            });

        return res.status(200).json({
            success: true,
            message: "Delivery location history fetched successfully",
            data: result
        });

    } catch (error) {
        console.error(
            "Customer delivery location history error:",
            error
        );

        if (
            error.message === "INVALID_CUSTOMER_ID" ||
            error.message === "INVALID_SHOP_ORDER_ID"
        ) {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        if (error.message === "ORDER_NOT_FOUND") {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to fetch delivery location history"
        });
    }
};
