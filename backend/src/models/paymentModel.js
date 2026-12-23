
import pool from "../config/database.js";

// ======================================
// GET CUSTOMER ORDER FOR PAYMENT
// ======================================
export const getOrderForPayment = async (orderId, customerId) => {
    const [rows] = await pool.execute(
        `SELECT
            id,
            customer_id,
            order_number,
            total_amount,
            payment_method,
            payment_status,
            order_status
         FROM orders
         WHERE id = ? AND customer_id = ?
         LIMIT 1`,
        [orderId, customerId]
    );

    return rows[0] || null;
};

// ======================================
// CREATE PAYMENT RECORD
// ======================================
export const createPaymentRecord = async ({
    orderId,
    customerId,
    razorpayOrderId,
    amount,
    currency = "INR"
}) => {
    const [result] = await pool.execute(
        `INSERT INTO payments (
            order_id,
            customer_id,
            razorpay_order_id,
            amount,
            currency,
            payment_status,
            payment_method
        ) VALUES (?, ?, ?, ?, ?, 'created', 'razorpay')`,
        [
            orderId,
            customerId,
            razorpayOrderId,
            amount,
            currency
        ]
    );

    return result.insertId;
};

// ======================================
// GET PAYMENT BY RAZORPAY ORDER ID
// ======================================
export const getPaymentByRazorpayOrderId = async (
    razorpayOrderId
) => {
    const [rows] = await pool.execute(
        `SELECT *
         FROM payments
         WHERE razorpay_order_id = ?
         LIMIT 1`,
        [razorpayOrderId]
    );

    return rows[0] || null;
};

// ======================================
// COMPLETE RAZORPAY PAYMENT
// UPDATE PAYMENT AND MAIN ORDER
// ======================================
export const completeRazorpayPayment = async ({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    customerId
}) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [payments] = await connection.execute(
            `SELECT *
             FROM payments
             WHERE razorpay_order_id = ?
               AND customer_id = ?
             LIMIT 1
             FOR UPDATE`,
            [razorpayOrderId, customerId]
        );

        if (payments.length === 0) {
            throw new Error("PAYMENT_NOT_FOUND");
        }

        const payment = payments[0];

        if (payment.payment_status === "paid") {
            throw new Error("PAYMENT_ALREADY_COMPLETED");
        }

        const [orders] = await connection.execute(
            `SELECT id, payment_status, payment_method, order_status
             FROM orders
             WHERE id = ?
               AND customer_id = ?
             LIMIT 1
             FOR UPDATE`,
            [payment.order_id, customerId]
        );

        if (orders.length === 0) {
            throw new Error("ORDER_NOT_FOUND");
        }

        const order = orders[0];

        if (order.payment_status === "paid") {
            throw new Error("ORDER_ALREADY_PAID");
        }

        if (order.payment_method !== "online") {
            throw new Error("INVALID_PAYMENT_METHOD");
        }

        if (order.order_status === "cancelled") {
            throw new Error("ORDER_CANCELLED");
        }

        await connection.execute(
            `UPDATE payments
             SET razorpay_payment_id = ?,
                 razorpay_signature = ?,
                 payment_status = 'paid',
                 failure_reason = NULL
             WHERE id = ?`,
            [
                razorpayPaymentId,
                razorpaySignature,
                payment.id
            ]
        );

        await connection.execute(
            `UPDATE orders
             SET payment_status = 'paid'
             WHERE id = ?
               AND customer_id = ?`,
            [payment.order_id, customerId]
        );

        await connection.commit();

        return {
            paymentId: payment.id,
            orderId: payment.order_id,
            paymentStatus: "paid"
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};

// ======================================
// MARK RAZORPAY PAYMENT AS FAILED
// ======================================
export const markRazorpayPaymentFailed = async ({
    razorpayOrderId,
    razorpayPaymentId,
    failureReason
}) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [payments] = await connection.execute(
            `SELECT id, payment_status
             FROM payments
             WHERE razorpay_order_id = ?
             LIMIT 1
             FOR UPDATE`,
            [razorpayOrderId]
        );

        if (payments.length === 0) {
            await connection.rollback();
            return false;
        }

        const payment = payments[0];

        if (payment.payment_status === "paid") {
            await connection.rollback();
            return false;
        }

        await connection.execute(
            `UPDATE payments
             SET razorpay_payment_id = ?,
                 payment_status = 'failed',
                 failure_reason = ?
             WHERE id = ?`,
            [
                razorpayPaymentId || null,
                failureReason || "Payment failed",
                payment.id
            ]
        );

        await connection.commit();

        return true;

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};

// ======================================
// GET CUSTOMER PAYMENT HISTORY
// ======================================
export const getCustomerPaymentHistory = async (customerId) => {
    const [rows] = await pool.execute(
        `SELECT
            p.id AS payment_id,
            p.order_id,
            p.razorpay_order_id,
            p.razorpay_payment_id,
            p.amount,
            p.currency,
            p.payment_status,
            p.payment_method,
            p.failure_reason,
            p.created_at,
            p.updated_at,
            o.order_number,
            o.order_status
         FROM payments p
         INNER JOIN orders o ON o.id = p.order_id
         WHERE p.customer_id = ?
         ORDER BY p.created_at DESC`,
        [customerId]
    );

    return rows;
};

// ======================================
// GET CUSTOMER PAYMENT DETAILS
// ======================================
export const getCustomerPaymentDetails = async (
    paymentId,
    customerId
) => {
    const [rows] = await pool.execute(
        `SELECT
            p.id AS payment_id,
            p.order_id,
            p.razorpay_order_id,
            p.razorpay_payment_id,
            p.amount,
            p.currency,
            p.payment_status,
            p.payment_method,
            p.failure_reason,
            p.created_at,
            p.updated_at,
            o.order_number,
            o.total_amount,
            o.payment_status AS order_payment_status,
            o.order_status
         FROM payments p
         INNER JOIN orders o ON o.id = p.order_id
         WHERE p.id = ?
           AND p.customer_id = ?
         LIMIT 1`,
        [paymentId, customerId]
    );

    return rows[0] || null;
};
