
import crypto from "crypto";
import razorpay from "../config/razorpay.js";

import {
    getOrderForPayment,
    createPaymentRecord,
    getPaymentByRazorpayOrderId,
    completeRazorpayPayment
} from "../models/paymentModel.js";

import {
    getRefundForProcessing,
    claimRefundRequest,
    updateRefundStatus
} from "../models/refundModel.js";

// ======================================
// CREATE RAZORPAY PAYMENT ORDER
// ======================================
export const createRazorpayPaymentService = async ({
    orderId,
    customerId
}) => {
    if (
        !Number.isInteger(Number(orderId)) ||
        Number(orderId) <= 0 ||
        !Number.isInteger(Number(customerId)) ||
        Number(customerId) <= 0
    ) {
        throw new Error("INVALID_ORDER_OR_CUSTOMER_ID");
    }

    const order = await getOrderForPayment(
        Number(orderId),
        Number(customerId)
    );

    if (!order) {
        throw new Error("ORDER_NOT_FOUND");
    }

    if (order.payment_status === "paid") {
        throw new Error("ORDER_ALREADY_PAID");
    }

    if (order.order_status === "cancelled") {
        throw new Error("ORDER_CANCELLED");
    }

    if (order.payment_method !== "online") {
        throw new Error("INVALID_PAYMENT_METHOD");
    }

    const amountInPaise = Math.round(
        Number(order.total_amount) * 100
    );

    if (
        !Number.isSafeInteger(amountInPaise) ||
        amountInPaise <= 0
    ) {
        throw new Error("INVALID_PAYMENT_AMOUNT");
    }

    const razorpayOrder = await razorpay.orders.create({
        amount: amountInPaise,
        currency: "INR",
        receipt: `order_${order.id}`
    });

    await createPaymentRecord({
        orderId: order.id,
        customerId: Number(customerId),
        razorpayOrderId: razorpayOrder.id,
        amount: order.total_amount,
        currency: "INR"
    });

    return {
        razorpayOrderId: razorpayOrder.id,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
        keyId: process.env.RAZORPAY_KEY_ID,
        orderId: order.id,
        orderNumber: order.order_number
    };
};

// ======================================
// VERIFY RAZORPAY PAYMENT
// ======================================
export const verifyRazorpayPaymentService = async ({
    orderId,
    customerId,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature
}) => {
    if (
        !Number.isInteger(Number(orderId)) ||
        Number(orderId) <= 0 ||
        !Number.isInteger(Number(customerId)) ||
        Number(customerId) <= 0
    ) {
        throw new Error("INVALID_ORDER_OR_CUSTOMER_ID");
    }

    if (
        !razorpayOrderId ||
        !razorpayPaymentId ||
        !razorpaySignature
    ) {
        throw new Error("MISSING_RAZORPAY_PAYMENT_DETAILS");
    }

    const payment = await getPaymentByRazorpayOrderId(
        razorpayOrderId
    );

    if (!payment) {
        throw new Error("PAYMENT_NOT_FOUND");
    }

    if (
        Number(payment.order_id) !== Number(orderId) ||
        Number(payment.customer_id) !== Number(customerId)
    ) {
        throw new Error("PAYMENT_OWNERSHIP_MISMATCH");
    }

    if (payment.payment_status === "paid") {
        throw new Error("PAYMENT_ALREADY_COMPLETED");
    }

    const generatedSignature = crypto
        .createHmac(
            "sha256",
            process.env.RAZORPAY_KEY_SECRET
        )
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest("hex");

    const generatedBuffer = Buffer.from(
        generatedSignature,
        "hex"
    );

    const receivedBuffer = Buffer.from(
        razorpaySignature,
        "hex"
    );

    if (
        generatedBuffer.length !== receivedBuffer.length ||
        !crypto.timingSafeEqual(
            generatedBuffer,
            receivedBuffer
        )
    ) {
        throw new Error("INVALID_RAZORPAY_SIGNATURE");
    }

    const razorpayPayment = await razorpay.payments.fetch(
        razorpayPaymentId
    );

    if (razorpayPayment.order_id !== razorpayOrderId) {
        throw new Error("RAZORPAY_ORDER_MISMATCH");
    }

    const expectedAmount = Math.round(
        Number(payment.amount) * 100
    );

    if (
        Number(razorpayPayment.amount) !== expectedAmount ||
        razorpayPayment.currency !== payment.currency
    ) {
        throw new Error("RAZORPAY_AMOUNT_OR_CURRENCY_MISMATCH");
    }

    if (
        razorpayPayment.status !== "captured" ||
        razorpayPayment.captured !== true
    ) {
        throw new Error("RAZORPAY_PAYMENT_NOT_CAPTURED");
    }

    const result = await completeRazorpayPayment({
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
        customerId: Number(customerId)
    });

    return {
        success: true,
        message: "Payment verified successfully",
        ...result
    };
};

// ======================================
// MAP RAZORPAY REFUND STATUS
// ======================================
const mapRazorpayRefundStatus = (status) => {
    if (status === "processed") {
        return "processed";
    }

    if (status === "failed") {
        return "failed";
    }

    if (status === "created") {
        return "pending";
    }

    throw new Error("UNKNOWN_RAZORPAY_REFUND_STATUS");
};

// ======================================
// SAVE RAZORPAY REFUND RESPONSE
// ======================================
const saveRazorpayRefund = async (refundId, razorpayRefund) => {
    const localStatus = mapRazorpayRefundStatus(
        razorpayRefund.status
    );

    await updateRefundStatus({
        refundId,
        razorpayRefundId: razorpayRefund.id,
        status: localStatus,
        failureReason:
            localStatus === "failed"
                ? razorpayRefund.error_description ||
                  razorpayRefund.error_reason ||
                  "Razorpay refund failed"
                : null
    });

    return {
        refundId,
        razorpayRefundId: razorpayRefund.id,
        refundStatus: localStatus
    };
};

// ======================================
// PROCESS RAZORPAY REFUND
// ======================================
export const processRazorpayRefundService = async (refundId) => {
    if (
        !Number.isSafeInteger(Number(refundId)) ||
        Number(refundId) <= 0
    ) {
        throw new Error("INVALID_REFUND_ID");
    }

    const refund = await getRefundForProcessing(
        Number(refundId)
    );

    if (!refund) {
        throw new Error("REFUND_NOT_FOUND");
    }

    if (refund.refund_status === "processed") {
        return {
            refundId: Number(refundId),
            refundStatus: "processed",
            message: "Refund has already been processed"
        };
    }

    if (refund.refund_status === "failed") {
        return {
            refundId: Number(refundId),
            refundStatus: "failed",
            message: "Refund previously failed and requires review"
        };
    }

    if (!refund.razorpay_payment_id) {
        throw new Error("RAZORPAY_PAYMENT_ID_NOT_FOUND");
    }

    if (refund.currency !== "INR") {
        throw new Error("UNSUPPORTED_REFUND_CURRENCY");
    }

    const amountInPaise = Math.round(
        Number(refund.refund_amount) * 100
    );

    if (
        !Number.isSafeInteger(amountInPaise) ||
        amountInPaise <= 0
    ) {
        throw new Error("INVALID_REFUND_AMOUNT");
    }

    // Stable receipt for identifying this refund.
    const receipt = `qb_refund_${refund.refund_id}`;

    // If a Razorpay refund ID is already stored,
    // fetch that exact refund instead of creating another.
    if (refund.razorpay_refund_id) {
        const existingRefund = await razorpay.payments.fetchRefund(
            refund.razorpay_payment_id,
            refund.razorpay_refund_id
        );

        return await saveRazorpayRefund(
            Number(refundId),
            existingRefund
        );
    }

    // If a request was previously started, reconcile
    // with Razorpay. Never blindly submit another request.
    if (refund.razorpay_request_started_at) {
        const response = await razorpay.payments.fetchMultipleRefund(
            refund.razorpay_payment_id,
            { count: 100 }
        );

        const refundList = Array.isArray(response)
            ? response
            : response.items || [];

        const existingRefund = refundList.find(
            (item) => item.receipt === receipt
        );

        if (existingRefund) {
            return await saveRazorpayRefund(
                Number(refundId),
                existingRefund
            );
        }

        return {
            refundId: Number(refundId),
            refundStatus: "pending",
            message:
                "Refund request was previously started. No matching refund is currently visible on Razorpay. Automatic resubmission is blocked to prevent duplicate refunds."
        };
    }

    // Only one request can claim the initial submission.
    const claimed = await claimRefundRequest(
        Number(refundId)
    );

    if (!claimed) {
        return {
            refundId: Number(refundId),
            refundStatus: "pending",
            message: "Refund request is already being processed"
        };
    }

    // Submit the refund to Razorpay.
    // If this call times out, the timestamp remains set.
    // A retry will reconcile rather than submit again.
    let razorpayRefund;

    try {
        razorpayRefund = await razorpay.payments.refund(
            refund.razorpay_payment_id,
            {
                amount: amountInPaise,
                speed: "normal",
                receipt,
                notes: {
                    internal_refund_id: String(refund.refund_id),
                    order_id: String(refund.order_id)
                }
            }
        );
    } catch (error) {
        return {
            refundId: Number(refundId),
            refundStatus: "pending",
            message:
                "Razorpay refund submission could not be confirmed. The refund remains pending and must be reconciled before another submission."
        };
    }

    return await saveRazorpayRefund(
        Number(refundId),
        razorpayRefund
    );
};
