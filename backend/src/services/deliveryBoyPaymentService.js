
import {
    getAllPendingDeliveryPayments,
    getDeliveryBoyPendingPayments,
    markDeliveryEarningAsPaid,
    getDeliveryBoyPaymentHistory,
    getDeliveryBoyPaymentSummary,
    getAllDeliveryBoysPaymentHistory
} from "../models/deliveryBoyPaymentModel.js";

// ======================================
// VALIDATE DELIVERY BOY ID
// ======================================
const validateDeliveryBoyId = (deliveryBoyId) => {
    if (
        !Number.isInteger(Number(deliveryBoyId)) ||
        Number(deliveryBoyId) <= 0
    ) {
        throw new Error("INVALID_DELIVERY_BOY_ID");
    }

    return Number(deliveryBoyId);
};

// ======================================
// VALIDATE EARNING ID
// ======================================
const validateEarningId = (earningId) => {
    if (
        !Number.isInteger(Number(earningId)) ||
        Number(earningId) <= 0
    ) {
        throw new Error("INVALID_EARNING_ID");
    }

    return Number(earningId);
};

// ======================================
// GET ALL PENDING PAYMENTS
// ======================================
export const getAllPendingDeliveryPaymentsService = async () => {
    return await getAllPendingDeliveryPayments();
};

// ======================================
// GET DELIVERY BOY PENDING PAYMENTS
// ======================================
export const getDeliveryBoyPendingPaymentsService = async (
    deliveryBoyId
) => {
    const validId = validateDeliveryBoyId(deliveryBoyId);

    return await getDeliveryBoyPendingPayments(validId);
};

// ======================================
// MARK DELIVERY EARNING AS PAID
// ======================================
export const markDeliveryEarningAsPaidService = async (
    earningId
) => {
    const validId = validateEarningId(earningId);

    const result = await markDeliveryEarningAsPaid(validId);

    if (result.affectedRows === 0) {
        throw new Error("EARNING_NOT_FOUND_OR_ALREADY_PAID");
    }

    return {
        earning_id: validId,
        payment_status: "paid",
        message: "Delivery earning marked as paid successfully"
    };
};

// ======================================
// GET DELIVERY BOY PAYMENT HISTORY
// ======================================
export const getDeliveryBoyPaymentHistoryService = async (
    deliveryBoyId
) => {
    const validId = validateDeliveryBoyId(deliveryBoyId);

    return await getDeliveryBoyPaymentHistory(validId);
};

// ======================================
// GET DELIVERY BOY PAYMENT SUMMARY
// ======================================
export const getDeliveryBoyPaymentSummaryService = async (
    deliveryBoyId
) => {
    const validId = validateDeliveryBoyId(deliveryBoyId);

    return await getDeliveryBoyPaymentSummary(validId);
};

// ======================================
// GET ALL DELIVERY BOYS PAYMENT HISTORY
// ======================================
export const getAllDeliveryBoysPaymentHistoryService = async () => {
    return await getAllDeliveryBoysPaymentHistory();
};
