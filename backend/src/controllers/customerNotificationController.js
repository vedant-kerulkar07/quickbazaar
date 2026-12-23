import { getCustomerNotificationsService } from "../services/customerNotificationService.js";

export const getMyCustomerNotifications = async (req, res) => {
    try {
        const result = await getCustomerNotificationsService(
            req.user.user_id,
            req.query
        );

        return res.status(200).json({
            success: true,
            ...result
        });
    } catch (error) {
        console.error("Get customer notifications error:", error);
        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to load notifications."
        });
    }
};
