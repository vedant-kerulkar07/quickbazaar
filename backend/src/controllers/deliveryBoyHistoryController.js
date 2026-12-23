import { getDeliveryHistoryService } from "../services/deliveryBoyHistoryService.js";

export const getMyDeliveryHistory = async (req, res) => {
    try {
        const result = await getDeliveryHistoryService(
            req.user.user_id,
            req.query
        );
        return res.status(200).json({
            success: true,
            message: "Delivery history fetched successfully",
            data: result
        });
    } catch (error) {
        return res.status(error.statusCode || 400).json({
            success: false,
            message: error.message || "Unable to fetch delivery history"
        });
    }
};
