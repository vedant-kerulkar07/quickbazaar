
import crypto from "crypto";

import {
    getPaymentByRazorpayOrderId,
    completeRazorpayPayment,
    markRazorpayPaymentFailed
} from "../models/paymentModel.js";

import {
    claimWebhookEvent,
    removeWebhookEvent
} from "../models/paymentWebhookModel.js";

// ======================================
// HANDLE RAZORPAY WEBHOOK
// ======================================
export const handleRazorpayWebhook = async (req, res) => {
    let claimedEventId = null;

    try {
        const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
        const receivedSignature = req.headers["x-razorpay-signature"];

        if (!webhookSecret || !receivedSignature) {
            return res.status(400).json({
                success: false,
                message: "Missing webhook configuration or signature"
            });
        }

        // ======================================
        // VERIFY RAW REQUEST BODY
        // ======================================
        if (!Buffer.isBuffer(req.body)) {
            return res.status(400).json({
                success: false,
                message: "Invalid webhook request body"
            });
        }

        const expectedSignature = crypto
            .createHmac("sha256", webhookSecret)
            .update(req.body)
            .digest("hex");

        const expectedBuffer = Buffer.from(
            expectedSignature,
            "hex"
        );

        const receivedBuffer = Buffer.from(
            receivedSignature,
            "hex"
        );

        if (
            !/^[a-fA-F0-9]{64}$/.test(receivedSignature) ||
            expectedBuffer.length !== receivedBuffer.length ||
            !crypto.timingSafeEqual(
                expectedBuffer,
                receivedBuffer
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid webhook signature"
            });
        }

        // ======================================
        // PARSE VERIFIED WEBHOOK PAYLOAD
        // ======================================
        const webhookEvent = JSON.parse(
            req.body.toString("utf8")
        );

        const eventId = req.headers["x-razorpay-event-id"];

        if (
            typeof eventId !== "string" ||
            !eventId.trim() ||
            typeof webhookEvent.event !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Missing or invalid webhook event ID"
            });
        }

        // ======================================
        // CLAIM EVENT
        // PREVENT DUPLICATE PROCESSING
        // ======================================
        const isNewEvent = await claimWebhookEvent({
            eventId,
            eventType: webhookEvent.event
        });

        if (!isNewEvent) {
            return res.status(200).json({
                success: true,
                message: "Duplicate webhook event ignored"
            });
        }

        claimedEventId = eventId;

        // ======================================
        // PAYMENT CAPTURED
        // ======================================
        if (webhookEvent.event === "payment.captured") {
            const paymentEntity =
                webhookEvent.payload?.payment?.entity;

            if (
                !paymentEntity?.id ||
                !paymentEntity?.order_id
            ) {
                throw new Error("INVALID_CAPTURED_PAYMENT_DATA");
            }

            const payment = await getPaymentByRazorpayOrderId(
                paymentEntity.order_id
            );

            if (!payment) {
                // Acknowledge unrelated Razorpay payments
                return res.status(200).json({
                    success: true,
                    message: "Payment does not belong to QuickBazaar"
                });
            }

            const expectedAmount = Math.round(
                Number(payment.amount) * 100
            );

            if (
                Number(paymentEntity.amount) !== expectedAmount ||
                paymentEntity.currency !== payment.currency
            ) {
                throw new Error("PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH");
            }

            await completeRazorpayPayment({
                razorpayOrderId: paymentEntity.order_id,
                razorpayPaymentId: paymentEntity.id,
                razorpaySignature: null,
                customerId: payment.customer_id
            });

            return res.status(200).json({
                success: true,
                message: "Payment captured successfully"
            });
        }

        // ======================================
        // PAYMENT FAILED
        // ======================================
        if (webhookEvent.event === "payment.failed") {
            const paymentEntity =
                webhookEvent.payload?.payment?.entity;

            if (
                !paymentEntity?.id ||
                !paymentEntity?.order_id
            ) {
                throw new Error("INVALID_FAILED_PAYMENT_DATA");
            }

            const payment = await getPaymentByRazorpayOrderId(
                paymentEntity.order_id
            );

            if (!payment) {
                return res.status(200).json({
                    success: true,
                    message: "Payment does not belong to QuickBazaar"
                });
            }

            const failureReason =
                paymentEntity.error_description ||
                paymentEntity.error_reason ||
                paymentEntity.error_code ||
                "Payment failed";

            await markRazorpayPaymentFailed({
                razorpayOrderId: paymentEntity.order_id,
                razorpayPaymentId: paymentEntity.id,
                failureReason
            });

            return res.status(200).json({
                success: true,
                message: "Failed payment recorded"
            });
        }

        // ======================================
        // OTHER EVENTS
        // ======================================
        return res.status(200).json({
            success: true,
            message: "Webhook event received"
        });

    } catch (error) {
        // ======================================
        // HANDLE ALREADY COMPLETED PAYMENT
        // ======================================
        if (
            error.message === "PAYMENT_ALREADY_COMPLETED" ||
            error.message === "ORDER_ALREADY_PAID"
        ) {
            return res.status(200).json({
                success: true,
                message: "Payment already processed"
            });
        }

        // ======================================
        // REMOVE EVENT IF PROCESSING FAILED
        // ALLOW RAZORPAY TO RETRY
        // ======================================
        if (claimedEventId) {
            try {
                await removeWebhookEvent(claimedEventId);
            } catch (removeError) {
                console.error(
                    "Webhook Event Cleanup Error:",
                    removeError
                );
            }
        }

        console.error("Razorpay Webhook Error:", error);

        return res.status(500).json({
            success: false,
            message: "Webhook processing failed"
        });
    }
};
