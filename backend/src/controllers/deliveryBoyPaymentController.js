
import {
    getAllPendingDeliveryPaymentsService,
    getDeliveryBoyPendingPaymentsService,
    markDeliveryEarningAsPaidService,
    getDeliveryBoyPaymentHistoryService,
    getDeliveryBoyPaymentSummaryService,
    getAllDeliveryBoysPaymentHistoryService
} from "../services/deliveryBoyPaymentService.js";

// ======================================
// GET ALL PENDING PAYMENTS (ADMIN)
// ======================================
export const getAllPendingDeliveryPaymentsController = async (
    req,
    res
) => {
    try {
        const payments =
            await getAllPendingDeliveryPaymentsService();

        return res.status(200).json({
            success: true,
            count: payments.length,
            payments
        });
    } catch (error) {
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch pending payments"
        });
    }
};

// ======================================
// GET ONE DELIVERY BOY PENDING PAYMENTS
// ======================================
export const getDeliveryBoyPendingPaymentsController = async (
    req,
    res
) => {
    try {
        const payments =
            await getDeliveryBoyPendingPaymentsService(
                req.user.user_id
            );

        return res.status(200).json({
            success: true,
            count: payments.length,
            payments
        });
    } catch (error) {
        console.error(error);

        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

// ======================================
// MARK EARNING AS PAID (ADMIN)
// ======================================
export const markDeliveryEarningAsPaidController = async (
    req,
    res
) => {
    try {
        const { earningId } = req.params;

        const result =
            await markDeliveryEarningAsPaidService(earningId);

        return res.status(200).json({
            success: true,
            ...result
        });
    } catch (error) {
        console.error(error);

        if (
            error.message ===
            "EARNING_NOT_FOUND_OR_ALREADY_PAID"
        ) {
            return res.status(404).json({
                success: false,
                message: error.message
            });
        }

        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

// ======================================
// GET DELIVERY BOY PAYMENT HISTORY
// ======================================
export const getDeliveryBoyPaymentHistoryController = async (
    req,
    res
) => {
    try {
        const payments =
            await getDeliveryBoyPaymentHistoryService(
                req.user.user_id
            );

        return res.status(200).json({
            success: true,
            count: payments.length,
            payments
        });
    } catch (error) {
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch payment history"
        });
    }
};

// ======================================
// GET DELIVERY BOY PAYMENT SUMMARY
// ======================================
export const getDeliveryBoyPaymentSummaryController = async (
    req,
    res
) => {
    try {
        const summary =
            await getDeliveryBoyPaymentSummaryService(
                req.user.user_id
            );

        return res.status(200).json({
            success: true,
            summary
        });
    } catch (error) {
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch payment summary"
        });
    }
};

// ======================================
// GET ALL DELIVERY BOYS PAYMENT HISTORY
// ======================================
export const getAllDeliveryBoysPaymentHistoryController = async (
    req,
    res
) => {
    try {
        const payments =
            await getAllDeliveryBoysPaymentHistoryService();

        return res.status(200).json({
            success: true,
            count: payments.length,
            payments
        });
    } catch (error) {
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch payment history"
        });
    }
};
