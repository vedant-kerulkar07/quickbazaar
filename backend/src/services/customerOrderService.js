
import {
    getCustomerOrderHistory,
    getCustomerOrderDetails,
    cancelCustomerOrder
} from "../models/customerOrderModel.js";

import {
    processRazorpayRefundService
} from "./paymentService.js";

// ======================================
// CREATE ERROR
// ======================================
const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// ======================================
// VALIDATE POSITIVE INTEGER
// ======================================
const isPositiveInteger = (value) => {
    return (
        Number.isSafeInteger(Number(value)) &&
        Number(value) > 0
    );
};

// ======================================
// GET CUSTOMER ORDER HISTORY
// ======================================
export const getCustomerOrderHistoryService = async (
    customerId,
    query = {}
) => {
    if (!isPositiveInteger(customerId)) {
        throw createError("Invalid customer ID");
    }

    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 10;

    if (
        !Number.isSafeInteger(page) ||
        page <= 0 ||
        !Number.isSafeInteger(limit) ||
        limit <= 0 ||
        limit > 100
    ) {
        throw createError("Invalid pagination values");
    }

    return await getCustomerOrderHistory(
        Number(customerId),
        page,
        limit
    );
};

// ======================================
// GET CUSTOMER ORDER DETAILS
// ======================================
export const getCustomerOrderDetailsService = async (
    customerId,
    orderId
) => {
    if (
        !isPositiveInteger(customerId) ||
        !isPositiveInteger(orderId)
    ) {
        throw createError("Invalid customer or order ID");
    }

    const order = await getCustomerOrderDetails(
        Number(customerId),
        Number(orderId)
    );

    if (!order) {
        throw createError("Order not found", 404);
    }

    return order;
};

// ======================================
// CANCEL CUSTOMER ORDER
// ======================================
export const cancelCustomerOrderService = async (
    customerId,
    orderId,
    reason
) => {
    if (
        !isPositiveInteger(customerId) ||
        !isPositiveInteger(orderId)
    ) {
        throw createError("Invalid customer or order ID");
    }

    if (
        reason !== undefined &&
        (
            typeof reason !== "string" ||
            reason.trim().length > 255
        )
    ) {
        throw createError("Invalid cancellation reason");
    }

    // First cancel the order and restore stock
    // inside the database transaction.
    const cancellation = await cancelCustomerOrder(
        Number(customerId),
        Number(orderId),
        reason?.trim() || null
    );

    // COD or unpaid online orders do not need refunds.
    if (
        !cancellation.refundRequired ||
        !cancellation.refundId
    ) {
        return {
            ...cancellation,
            refund: null
        };
    }

    // Process the refund after the cancellation transaction commits.
    try {
        const refund = await processRazorpayRefundService(
            cancellation.refundId
        );

        return {
            ...cancellation,
            refund
        };

    } catch (error) {
        // Cancellation has already committed.
        // Do not report that cancellation failed because
        // the external refund service is unavailable.
        return {
            ...cancellation,
            refund: {
                refundId: cancellation.refundId,
                refundStatus: "pending",
                message:
                    "Order cancelled successfully. Refund processing is pending and requires reconciliation."
            }
        };
    }
};
