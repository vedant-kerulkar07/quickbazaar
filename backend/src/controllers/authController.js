import {
    registerUserService,
    loginUserService,
    changePasswordService,
    setupDeliveryBoyPasswordService,
    setupShopOwnerPasswordService
} from "../services/authService.js";

// ======================================
// AUTH COOKIE CONFIGURATION
// ======================================
const COOKIE_NAME = "qb_token";

const getCookieOptions = () => {
    const isProduction = process.env.NODE_ENV === "production";
    const configuredSameSite = (
        process.env.COOKIE_SAME_SITE ||
        (isProduction ? "none" : "lax")
    ).toLowerCase();
    const sameSite = ["strict", "lax", "none"].includes(configuredSameSite)
        ? configuredSameSite
        : "lax";

    return {
        httpOnly: true,
        secure: process.env.COOKIE_SECURE === "true" ||
            (isProduction || sameSite === "none"),
        sameSite,
        path: "/"
    };
};

// ======================================
// ERROR HANDLER
// ======================================
const handleError = (res, error, fallbackMessage) => {
    console.error("Auth Controller Error:", error);

    if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
            success: false,
            message: "Email or phone number already exists"
        });
    }

    return res.status(error.statusCode || 500).json({
        success: false,
        message: error.statusCode
            ? error.message
            : fallbackMessage
    });
};

// ======================================
// REGISTER CUSTOMER
// ======================================
export const registerUser = async (req, res) => {
    try {
        const user = await registerUserService(req.body);

        return res.status(201).json({
            success: true,
            message: "User registered successfully",
            user
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Internal server error"
        );
    }
};

// ======================================
// LOGIN USER
// ======================================
export const loginUser = async (req, res) => {
    try {
        const result = await loginUserService(req.body);

        res.cookie(
            COOKIE_NAME,
            result.token,
            getCookieOptions()
        );

        return res.status(200).json({
            success: true,
            message: "Login successful",
            user: result.user
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Internal server error"
        );
    }
};

// ======================================
// LOGOUT USER
// ======================================
export const logoutUser = (req, res) => {
    res.clearCookie(
        COOKIE_NAME,
        getCookieOptions()
    );

    return res.status(200).json({
        success: true,
        message: "Logout successful"
    });
};

// ======================================
// CHANGE PASSWORD
// ======================================
export const changePassword = async (req, res) => {
    try {
        const result = await changePasswordService(
            req.user.user_id,
            req.body
        );

        res.clearCookie(
            COOKIE_NAME,
            getCookieOptions()
        );

        return res.status(200).json({
            success: true,
            message: result.message
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Internal server error"
        );
    }
};

// ======================================
// DELIVERY PARTNER PASSWORD SETUP
// ======================================
export const setupDeliveryBoyPassword = async (req, res) => {
    try {
        const { token, password, confirmPassword } = req.body || {};

        const result = await setupDeliveryBoyPasswordService(
            token,
            password,
            confirmPassword
        );

        return res.status(200).json({
            success: true,
            message: result.message
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to complete Delivery Partner registration."
        );
    }
};

export const setupShopOwnerPassword = async (req, res) => {
    try {
        const { token, password, confirmPassword } = req.body || {};
        const result = await setupShopOwnerPasswordService(
            token,
            password,
            confirmPassword
        );
        return res.status(200).json({
            success: true,
            message: result.message
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to complete Shop Owner registration."
        );
    }
};