import {
    getDeliveryPartnerProfileService,
    updateDeliveryPartnerProfileService
} from "../services/deliveryBoyProfileService.js";

export const getMyDeliveryPartnerProfile = async (req, res) => {
    try {
        const profile = await getDeliveryPartnerProfileService(
            req.user.user_id
        );
        return res.status(200).json({
            success: true,
            message: "Delivery Partner profile fetched successfully",
            data: profile
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode ? error.message : "Unable to fetch profile"
        });
    }
};

export const updateMyDeliveryPartnerProfile = async (req, res) => {
    try {
        const profile = await updateDeliveryPartnerProfileService(
            req.user.user_id,
            req.body
        );
        return res.status(200).json({
            success: true,
            message: "Delivery Partner profile updated successfully",
            data: profile
        });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "Email or phone number already exists."
            });
        }
        return res.status(error.statusCode || 400).json({
            success: false,
            message: error.message || "Unable to update profile"
        });
    }
};
