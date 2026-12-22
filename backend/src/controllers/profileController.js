import {
    getMyProfileService,
    updateMyProfileService
} from "../services/profileService.js";

// ======================================
// HANDLE ERRORS
// ======================================
const handleError = (res, error, action) => {
    if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
            success: false,
            message: "Email or phone number already exists"
        });
    }

    if (error.statusCode) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message
        });
    }

    console.error(`${action} Error:`, error.message);

    return res.status(500).json({
        success: false,
        message: "Internal server error"
    });
};

// ======================================
// GET MY PROFILE
// ======================================
export const getMyProfile = async (req, res) => {
    try {
        const user = await getMyProfileService(req.user.user_id);

        return res.status(200).json({
            success: true,
            message: "Profile fetched successfully",
            user
        });

    } catch (error) {
        return handleError(res, error, "Get Profile");
    }
};

// ======================================
// UPDATE MY PROFILE
// ======================================
export const updateMyProfile = async (req, res) => {
    try {
        const updatedUser = await updateMyProfileService(
            req.user.user_id,
            req.body
        );

        return res.status(200).json({
            success: true,
            message: "Profile updated successfully",
            user: updatedUser
        });

    } catch (error) {
        return handleError(res, error, "Update Profile");
    }
};