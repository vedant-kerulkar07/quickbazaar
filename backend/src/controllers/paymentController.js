
import {
    createRazorpayPaymentService,
    verifyRazorpayPaymentService
} from "../services/paymentService.js";

// ======================================
// CREATE RAZORPAY ORDER
// ======================================
export const createRazorpayPayment = async (req, res) => {
    try {
        const customerId = req.user.user_id;
        const { orderId } = req.body;

        const paymentData = await createRazorpayPaymentService({
            orderId,
            customerId
        });

        return res.status(200).json({
            success: true,
            message: "Razorpay order created successfully",
            data: paymentData
        });

    } catch (error) {
        console.error("Create Razorpay Payment Error:", error);

        const errors = {
            INVALID_ORDER_OR_CUSTOMER_ID: [400, "Invalid order or customer ID"],
            ORDER_NOT_FOUND: [404, "Order not found"],
            ORDER_ALREADY_PAID: [400, "Order is already paid"],
            ORDER_CANCELLED: [400, "Cancelled orders cannot be paid"],
            INVALID_PAYMENT_METHOD: [400, "Order payment method must be online"],
            INVALID_PAYMENT_AMOUNT: [400, "Invalid payment amount"],
            PENDING_PAYMENT_AMOUNT_MISMATCH: [409, "Pending payment amount does not match the order"]
        };

        const [status, message] = errors[error.message] || [
            500,
            "Unable to create payment order"
        ];

        return res.status(status).json({
            success: false,
            message
        });
    }
};

// ======================================
// VERIFY RAZORPAY PAYMENT
// ======================================
export const verifyRazorpayPayment = async (req, res) => {
    try {
        const customerId = req.user.user_id;

        const {
            orderId,
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature
        } = req.body;

        const result = await verifyRazorpayPaymentService({
            orderId,
            customerId,
            razorpayOrderId: razorpay_order_id,
            razorpayPaymentId: razorpay_payment_id,
            razorpaySignature: razorpay_signature
        });

        return res.status(200).json({
            success: true,
            message: result.message,
            data: result
        });

    } catch (error) {
        console.error("Verify Razorpay Payment Error:", error);

        const errors = {
            INVALID_ORDER_OR_CUSTOMER_ID: [400, "Invalid order or customer ID"],
            MISSING_RAZORPAY_PAYMENT_DETAILS: [400, "Payment details are required"],
            PAYMENT_NOT_FOUND: [404, "Payment record not found"],
            PAYMENT_OWNERSHIP_MISMATCH: [403, "Payment does not belong to this customer or order"],
            PAYMENT_ALREADY_COMPLETED: [409, "Payment is already completed"],
            INVALID_RAZORPAY_SIGNATURE: [400, "Invalid payment signature"],
            RAZORPAY_ORDER_MISMATCH: [400, "Razorpay order mismatch"],
            RAZORPAY_AMOUNT_OR_CURRENCY_MISMATCH: [400, "Payment amount or currency mismatch"],
            RAZORPAY_PAYMENT_NOT_CAPTURED: [400, "Payment has not been captured"],
            ORDER_NOT_FOUND: [404, "Order not found"],
            ORDER_ALREADY_PAID: [409, "Order is already paid"],
            ORDER_CANCELLED: [400, "Cancelled orders cannot be paid"],
            INVALID_PAYMENT_METHOD: [400, "Invalid payment method"]
        };

        const [status, message] = errors[error.message] || [
            500,
            "Unable to verify payment"
        ];

        return res.status(status).json({
            success: false,
            message
        });
    }
};
