import { getDeliveryPartnerNotifications } from "../models/deliveryBoyNotificationModel.js";

export const getMyDeliveryNotifications = async (req, res) => {
    try {
        const page = Number(req.query.page ?? 1);
        const limit = Number(req.query.limit ?? 20);
        if (
            !Number.isInteger(page) ||
            page < 1 ||
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 100
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters"
            });
        }
        const result = await getDeliveryPartnerNotifications(
            req.user.user_id,
            page,
            limit
        );
        return res.status(200).json({
            success: true,
            message: "Notifications fetched successfully",
            data: result
        });
    } catch (error) {
        console.error("GET DELIVERY NOTIFICATIONS ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch notifications"
        });
    }
};
