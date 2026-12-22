
import {
    getAdminDashboardService,
    getUsersService,
    getUserDetailsService,
    changeUserStatusService,
    createShopOwnerService
} from "../services/adminService.js";

// ======================================
// ERROR HANDLER
// ======================================
const handleError = (res, error, fallbackMessage) => {
    console.error("Admin Controller Error:", error);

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
// ADMIN DASHBOARD
// ======================================
export const getAdminDashboard = async (req, res) => {
    try {
        const stats = await getAdminDashboardService();

        return res.status(200).json({
            success: true,
            message: "Admin dashboard data fetched successfully",
            stats
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to fetch admin dashboard data"
        );
    }
};

// ======================================
// GET ALL USERS
// ======================================
export const getUsers = async (req, res) => {
    try {
        const users = await getUsersService(req.query);

        const page = Number(req.query.page ?? 1);
        const limit = Number(req.query.limit ?? 10);

        return res.status(200).json({
            success: true,
            message: "Users fetched successfully",
            count: users.length,
            page,
            limit,
            users
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Failed to fetch users"
        );
    }
};

// ======================================
// GET USER DETAILS
// ======================================
export const getUserDetails = async (req, res) => {
    try {
        const user = await getUserDetailsService(req.params.id);

        return res.status(200).json({
            success: true,
            message: "User details fetched successfully",
            user
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Failed to fetch user details"
        );
    }
};

// ======================================
// CHANGE USER STATUS
// ======================================
export const changeUserStatus = async (req, res) => {
    try {
        const result = await changeUserStatusService(
            req.params.id,
            req.body.status,
            req.user.user_id
        );

        return res.status(200).json({
            success: true,
            message: `User status updated to ${result.status}`
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Failed to update user status"
        );
    }
};

// ======================================
// CREATE SHOP OWNER ACCOUNT
// ======================================
export const createShopOwnerAccount = async (req, res) => {
    try {
        const result = await createShopOwnerService(req.body);

        return res.status(201).json({
            success: true,
            message: "Shop owner account created successfully",
            shop_owner: result.shop_owner,
            temporary_password: result.temporary_password,
            note: "Share this temporary password securely. The shop owner should change it after logging in."
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Failed to create shop owner account"
        );
    }
};
