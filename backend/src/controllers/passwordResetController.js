import {
    forgotPasswordService,
    resetPasswordService
} from "../services/passwordResetService.js";

// ======================================
// HANDLE ERRORS
// ======================================
const handleError = (res, error, action) => {
    if (error.statusCode) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message
        });
    }

    console.error(`${action} Error:`, error);

    return res.status(500).json({
        success: false,
        message: "Internal server error"
    });
};

// ======================================
// FORGOT PASSWORD API
// ======================================
export const forgotPassword = async (req, res) => {
    try {
        const result = await forgotPasswordService(req.body);

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        return handleError(res, error, "Forgot Password");
    }
};

// ======================================
// RESET PASSWORD API
// ======================================
export const resetPassword = async (req, res) => {
    try {
        const result = await resetPasswordService(req.body);

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        return handleError(res, error, "Reset Password");
    }
};