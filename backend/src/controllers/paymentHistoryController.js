
import {
    getCustomerPaymentHistory,
    getCustomerPaymentDetails
} from "../models/paymentModel.js";

// ======================================
// GET CUSTOMER PAYMENT HISTORY
// ======================================
export const getMyPaymentHistory = async (req, res) => {
    try {
        const customerId = req.user.user_id;

        const payments = await getCustomerPaymentHistory(customerId);

        return res.status(200).json({
            success: true,
            message: "Payment history fetched successfully",
            count: payments.length,
            payments
        });

    } catch (error) {
        console.error("Get Payment History Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch payment history"
        });
    }
};

// ======================================
// GET CUSTOMER PAYMENT DETAILS
// ======================================
export const getMyPaymentDetails = async (req, res) => {
    try {
        const customerId = req.user.user_id;
        const paymentId = Number(req.params.paymentId);

        if (!Number.isSafeInteger(paymentId) || paymentId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid payment ID"
            });
        }

        const payment = await getCustomerPaymentDetails(
            paymentId,
            customerId
        );

        if (!payment) {
            return res.status(404).json({
                success: false,
                message: "Payment not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Payment details fetched successfully",
            payment
        });

    } catch (error) {
        console.error("Get Payment Details Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch payment details"
        });
    }
};
