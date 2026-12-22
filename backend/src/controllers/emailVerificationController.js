import {
    sendVerificationEmailService,
    verifyEmailService,
    resendVerificationEmailService
} from "../services/emailVerificationService.js";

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
        message: action === "Send Verification Email"
            ? "Unable to send verification email"
            : "Unable to verify email"
    });
};

// ======================================
// SEND VERIFICATION EMAIL
// ======================================
export const sendVerificationEmail = async (req, res) => {
    try {
        const result = await sendVerificationEmailService(
            req.user.user_id
        );

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Send Verification Email"
        );
    }
};

// ======================================
// VERIFY EMAIL
// ======================================
export const verifyEmail = async (req, res) => {
    try {
        const result = await verifyEmailService(
            req.params.token
        );

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Verify Email"
        );
    }
};

// ======================================
// RESEND VERIFICATION EMAIL
// ======================================
export const resendVerificationEmail = async (req, res) => {
    try {
        const result = await resendVerificationEmailService(
            req.user.user_id
        );

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Send Verification Email"
        );
    }
};