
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
    deliveryBoyId
) => {
    validateDeliveryBoyId(deliveryBoyId);

    return await getDeliveryBoyEarningsSummary(deliveryBoyId);
};

// ======================================
// GET DELIVERY BOY EARNINGS HISTORY
// ======================================
export const getDeliveryBoyEarningsHistoryService = async (
    deliveryBoyId
) => {
    validateDeliveryBoyId(deliveryBoyId);

    return await getDeliveryBoyEarningsHistory(deliveryBoyId);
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
