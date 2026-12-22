
import {
    registerUserService,
    loginUserService,
    changePasswordService
} from "../services/authService.js";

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
// REGISTER USER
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

        return res.status(200).json({
            success: true,
            message: "Login successful",
            token: result.token,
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
// CHANGE PASSWORD
// ======================================
export const changePassword = async (req, res) => {
    try {
        const result = await changePasswordService(
            req.user.user_id,
            req.body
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
