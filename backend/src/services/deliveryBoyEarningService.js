
import {
    getDeliveryBoyEarningsSummary,
    getDeliveryBoyEarningsHistory,
    getDeliveryBoyEarningDetails,
    getAllDeliveryBoysEarnings,
    getAdminDeliveryBoyEarnings
} from "../models/deliveryBoyEarningModel.js";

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
};

// ======================================
// GET DELIVERY BOY EARNINGS SUMMARY
// ======================================
export const getDeliveryBoyEarningsSummaryService = async (
    deliveryBoyId,
    query = {}
) => {
    validateDeliveryBoyId(deliveryBoyId);
    if (query.date_from && !/^\d{4}-\d{2}-\d{2}$/.test(query.date_from)) {
        throw new Error("INVALID_START_DATE");
    }
    if (query.date_to && !/^\d{4}-\d{2}-\d{2}$/.test(query.date_to)) {
        throw new Error("INVALID_END_DATE");
    }
    return await getDeliveryBoyEarningsSummary(deliveryBoyId, query);
};

// ======================================
// GET DELIVERY BOY EARNINGS HISTORY
// ======================================
export const getDeliveryBoyEarningsHistoryService = async (
    deliveryBoyId,
    query = {}
) => {
    validateDeliveryBoyId(deliveryBoyId);
    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 20);
    if (!Number.isInteger(page) || page < 1) throw new Error("INVALID_PAGE");
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error("INVALID_LIMIT");
    if (query.date_from && !/^\d{4}-\d{2}-\d{2}$/.test(query.date_from)) throw new Error("INVALID_START_DATE");
    if (query.date_to && !/^\d{4}-\d{2}-\d{2}$/.test(query.date_to)) throw new Error("INVALID_END_DATE");
    if (query.payment_status && !["pending", "paid"].includes(query.payment_status)) throw new Error("INVALID_PAYMENT_STATUS");
    return await getDeliveryBoyEarningsHistory(deliveryBoyId, query);
};

// ======================================
// GET SINGLE DELIVERY EARNING DETAILS
// ======================================
export const getDeliveryBoyEarningDetailsService = async (
    deliveryBoyId,
    earningId
) => {
    validateDeliveryBoyId(deliveryBoyId);
    validateEarningId(earningId);

    const earning = await getDeliveryBoyEarningDetails(
        deliveryBoyId,
        earningId
    );

    if (!earning) {
        throw new Error("EARNING_NOT_FOUND");
    }

    return earning;
};

// ======================================
// GET ALL DELIVERY BOYS EARNINGS
// ADMIN
// ======================================
export const getAllDeliveryBoysEarningsService = async () => {
    return await getAllDeliveryBoysEarnings();
};

// ======================================
// GET SINGLE DELIVERY BOY EARNINGS
// ADMIN
// ======================================
export const getAdminDeliveryBoyEarningsService = async (
    deliveryBoyId
) => {
    validateDeliveryBoyId(deliveryBoyId);

    const earnings = await getAdminDeliveryBoyEarnings(
        deliveryBoyId
    );

    if (!earnings) {
        throw new Error("DELIVERY_BOY_NOT_FOUND");
    }

    return earnings;
};
