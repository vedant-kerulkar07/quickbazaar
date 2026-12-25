
import {
    getAdminDashboardService,
    getUsersService,
    getUserDetailsService,
    changeUserStatusService,
    getAdminShopOwnersService,
    getAdminShopOwnerDetailsService,
    getEligibleAdminShopOwnersService,
    createShopOwnerService,
    approveShopOwnerAccountService,
    resendShopOwnerInvitationService,
    getAdminOrdersService,
    getAdminOrderDetailsService,
    cancelAdminOrderService,
    getAdminReportsService,
    getAdminProductVerificationQueueService,
    getAdminProductVerificationDetailsService,
    approveAdminProductVerificationService,
    rejectAdminProductVerificationService,
    requestAdminProductCorrectionService,
    retryAdminProductVerificationService
} from "../services/adminService.js";
import { processRazorpayRefundService } from "../services/paymentService.js";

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
            data: result
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Failed to create shop owner account"
        );
    }
};

export const approveShopOwnerAccount = async (req, res) => {
    try {
        const result = await approveShopOwnerAccountService(req.params.shopOwnerId);
        return res.status(200).json({
            success: true,
            message: "Shop Owner account approved successfully.",
            data: result
        });
    } catch (error) {
        return handleError(res, error, "Unable to approve Shop Owner account.");
    }
};

export const resendShopOwnerInvitation = async (req, res) => {
    try {
        const result = await resendShopOwnerInvitationService(req.params.shopOwnerId);
        return res.status(200).json({
            success: true,
            message: result.message,
            data: result
        });
    } catch (error) {
        return handleError(res, error, "Unable to resend Shop Owner invitation.");
    }
};

export const getAdminShopOwners = async (req, res) => {
    try {
        const result = await getAdminShopOwnersService(req.query);
        return res.status(200).json({
            success: true,
            message: "Shop Owners fetched successfully.",
            data: result.owners,
            pagination: {
                total: result.total,
                page: result.page,
                limit: result.limit,
                totalPages: Math.ceil(result.total / result.limit)
            }
        });
    } catch (error) {
        return handleError(res, error, "Unable to fetch Shop Owners.");
    }
};

export const getAdminShopOwnerDetails = async (req, res) => {
    try {
        const owner = await getAdminShopOwnerDetailsService(
            req.params.shopOwnerId
        );
        return res.status(200).json({
            success: true,
            message: "Shop Owner details fetched successfully.",
            data: owner
        });
    } catch (error) {
        return handleError(res, error, "Unable to fetch Shop Owner details.");
    }
};

export const getEligibleAdminShopOwners = async (req, res) => {
    try {
        const result = await getEligibleAdminShopOwnersService(req.query);
        return res.status(200).json({
            success: true,
            message: "Eligible Shop Owners fetched successfully.",
            data: result.owners,
            pagination: {
                total: result.total,
                page: result.page,
                limit: result.limit,
                totalPages: Math.ceil(result.total / result.limit)
            }
        });
    } catch (error) {
        return handleError(res, error, "Unable to fetch eligible Shop Owners.");
    }
};

export const getAdminOrders = async (req, res) => {
    try {
        const result = await getAdminOrdersService(req.query);
        return res.status(200).json({
            success: true,
            message: "Orders fetched successfully",
            data: result.orders,
            pagination: result.pagination
        });
    } catch (error) {
        return handleError(res, error, "Failed to fetch orders");
    }
};

export const getAdminOrderDetails = async (req, res) => {
    try {
        const order = await getAdminOrderDetailsService(req.params.id);
        return res.status(200).json({
            success: true,
            message: "Order details fetched successfully",
            data: order
        });
    } catch (error) {
        return handleError(res, error, "Failed to fetch order details");
    }
};

export const cancelAdminOrder = async (req, res) => {
    try {
        const result = await cancelAdminOrderService(
            req.params.id,
            req.body?.reason,
            req.user.user_id
        );
        let refund = null;
        if (result.refundId) {
            try {
                refund = await processRazorpayRefundService(result.refundId);
            } catch (refundError) {
                console.error("Admin cancellation refund processing error:", refundError.message);
                refund = { refundId: result.refundId, refundStatus: "pending" };
            }
        }
        return res.status(200).json({
            success: true,
            message: refund?.refundStatus === "processed"
                ? "Order cancelled and refund processed"
                : "Order cancelled successfully",
            data: { ...result, refund }
        });
    } catch (error) {
        return handleError(res, error, "Failed to cancel order");
    }
};

export const processAdminRefund = async (req, res) => {
    try {
        const result = await processRazorpayRefundService(req.params.refundId);
        return res.status(200).json({
            success: true,
            message: "Refund status updated",
            data: result
        });
    } catch (error) {
        return handleError(res, error, "Failed to process refund");
    }
};

export const getAdminReports = async (req, res) => {
    try {
        const reports = await getAdminReportsService(req.query);
        return res.status(200).json({
            success: true,
            message: "Admin reports fetched successfully",
            data: reports
        });
    } catch (error) {
        return handleError(res, error, "Failed to fetch reports");
    }
};

export const exportAdminReport = async (req, res) => {
    try {
        const reports = await getAdminReportsService(req.query);
        const rows = [
            ["Metric", "Value"],
            ["Total orders", reports.summary.total_orders],
            ["Total sales", reports.summary.total_sales],
            ["Completed orders", reports.summary.completed_orders],
            ["Pending orders", reports.summary.pending_orders],
            ["Cancelled orders", reports.summary.cancelled_orders],
            ["Successful payments", reports.summary.successful_payments],
            ["Refund total", reports.summary.refund_total]
        ];
        reports.dailySales.forEach((row) => rows.push(["Daily revenue", `${row.period},${row.orders},${row.revenue}`]));
        const csv = rows.map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", "attachment; filename=\"quickbazaar-report.csv\"");
        return res.status(200).send(csv);
    } catch (error) {
        return handleError(res, error, "Failed to export report");
    }
};

export const getAdminProductVerifications = async (req, res) => {
    try {
        const result = await getAdminProductVerificationQueueService(req.query);
        return res.status(200).json({
            success: true,
            message: "Product verifications fetched successfully.",
            data: result.items,
            pagination: result.pagination,
            queue: result.queue
        });
    } catch (error) {
        return handleError(res, error, "Unable to fetch product verifications.");
    }
};

export const getAdminProductVerificationDetails = async (req, res) => {
    try {
        const details = await getAdminProductVerificationDetailsService(
            req.params.productId
        );
        return res.status(200).json({
            success: true,
            message: "Product verification details fetched successfully.",
            data: details
        });
    } catch (error) {
        return handleError(res, error, "Unable to fetch product verification details.");
    }
};

export const approveAdminProductVerification = async (req, res) => {
    try {
        const result = await approveAdminProductVerificationService(
            req.params.productId,
            req.user.user_id,
            req.body?.note
        );
        return res.status(200).json({
            success: true,
            message: "Product approved for customers.",
            data: result
        });
    } catch (error) {
        return handleError(res, error, "Unable to approve this product.");
    }
};

export const rejectAdminProductVerification = async (req, res) => {
    try {
        const result = await rejectAdminProductVerificationService(
            req.params.productId,
            req.user.user_id,
            req.body?.reason
        );
        return res.status(200).json({
            success: true,
            message: "Product verification rejected.",
            data: result
        });
    } catch (error) {
        return handleError(res, error, "Unable to reject this product.");
    }
};

export const requestAdminProductCorrection = async (req, res) => {
    try {
        const result = await requestAdminProductCorrectionService(
            req.params.productId,
            req.user.user_id,
            req.body?.instructions
        );
        return res.status(200).json({
            success: true,
            message: "Product correction requested.",
            data: result
        });
    } catch (error) {
        return handleError(res, error, "Unable to request product corrections.");
    }
};

export const retryAdminProductVerification = async (req, res) => {
    try {
        const result = await retryAdminProductVerificationService(
            req.params.productId,
            req.user.user_id,
            req.body?.note
        );
        return res.status(200).json({
            success: true,
            message: "Product verification retry queued.",
            data: result
        });
    } catch (error) {
        return handleError(res, error, "Unable to retry product verification.");
    }
};
