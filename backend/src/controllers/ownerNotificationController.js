import { getOwnerNotifications } from "../models/ownerNotificationModel.js";

export const getMyNotifications = async (req, res) => {
    try {
        const data = await getOwnerNotifications(req.user.user_id);
        return res.status(200).json({ success: true, data });
    } catch (error) {
        console.error("Get Shop Owner notifications error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load notifications."
        });
    }
};
