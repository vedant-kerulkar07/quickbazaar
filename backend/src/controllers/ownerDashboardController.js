import { getOwnerDashboardSummary } from "../models/ownerDashboardModel.js";

export const getMyDashboardSummary = async (req, res) => {
    try {
        const data = await getOwnerDashboardSummary(req.user.user_id);
        return res.status(200).json({
            success: true,
            data
        });
    } catch (error) {
        console.error("Get Shop Owner dashboard summary error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load dashboard summary."
        });
    }
};
