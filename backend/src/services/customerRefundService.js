import {
    getCustomerRefundHistory,
    getCustomerRefundDetails
} from "../models/refundModel.js";

const isPositiveInteger = (value) =>
    Number.isSafeInteger(Number(value)) && Number(value) > 0;

export const getCustomerRefundHistoryService = async (
    customerId,
    query = {}
) => {
    if (!isPositiveInteger(customerId)) {
        const error = new Error("Invalid customer ID");
        error.statusCode = 400;
        throw error;
    }

    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 20);
    if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > 100
    ) {
        const error = new Error("Invalid pagination values");
        error.statusCode = 400;
        throw error;
    }

    return getCustomerRefundHistory(
        Number(customerId),
        page,
        limit
    );
};

export const getCustomerRefundDetailsService = async (
    customerId,
    refundId
) => {
    if (!isPositiveInteger(customerId) || !isPositiveInteger(refundId)) {
        const error = new Error("Invalid customer or refund ID");
        error.statusCode = 400;
        throw error;
    }

    const refund = await getCustomerRefundDetails(
        Number(refundId),
        Number(customerId)
    );

    if (!refund) {
        const error = new Error("Refund not found");
        error.statusCode = 404;
        throw error;
    }

    return refund;
};
