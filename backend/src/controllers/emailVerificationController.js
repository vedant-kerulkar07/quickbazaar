import {
    sendVerificationEmailService,
    verifyEmailService,
    resendVerificationEmailService,
    resendVerificationEmailByEmailService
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
        message: `Unable to ${action.toLowerCase()}`
    });
};

// ======================================
// SEND VERIFICATION EMAIL
// AUTHENTICATED USER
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
// PUBLIC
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
// AUTHENTICATED USER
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
            "Resend Verification Email"
        );
    }
};

// ======================================
// PUBLIC RESEND BY EMAIL ADDRESS
// ======================================
export const resendVerificationEmailByEmail = async (req, res) => {
    try {
        await resendVerificationEmailByEmailService(
            req.body.email
        );

        // Generic response prevents account enumeration.
        return res.status(200).json({
            success: true,
            message:
                "If an account exists and needs verification, a verification email will be sent."
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Resend Verification Email"
        );
    }
};