
import pool from "../config/database.js";

// ======================================
// GET PAID PAYMENT FOR REFUND
// Must be called inside an existing transaction.
// ======================================
export const getPaymentForRefund = async (
    connection,
    orderId,
    customerId
) => {
    const [rows] = await connection.execute(
        `SELECT
            id,
            order_id,
            customer_id,
            razorpay_payment_id,
            amount,
            currency,
            payment_status
         FROM payments
         WHERE order_id = ?
           AND customer_id = ?
           AND payment_status = 'paid'
         LIMIT 1
         FOR UPDATE`,
        [orderId, customerId]
    );

    return rows[0] || null;
};

// ======================================
// CREATE REFUND RECORD
// ======================================
export const createRefundRecord = async (
    connection,
    {
        orderId,
        paymentId,
        customerId,
        refundAmount,
        reason
    }
) => {
    const [result] = await connection.execute(
        `INSERT INTO refunds (
            order_id,
            payment_id,
            customer_id,
            refund_amount,
            reason,
            refund_status
         ) VALUES (?, ?, ?, ?, ?, 'pending')`,
        [
            orderId,
            paymentId,
            customerId,
            refundAmount,
            reason || null
        ]
    );

    return result.insertId;
};

// ======================================
// CLAIM REFUND REQUEST
// Prevents duplicate initial submissions.
// ======================================
export const claimRefundRequest = async (refundId) => {
    const [result] = await pool.execute(
        `UPDATE refunds
         SET razorpay_request_started_at = CURRENT_TIMESTAMP
         WHERE id = ?
           AND refund_status = 'pending'
           AND razorpay_request_started_at IS NULL`,
        [refundId]
    );

    return result.affectedRows === 1;
};

// ======================================
// UPDATE REFUND STATUS
// ======================================
export const updateRefundStatus = async ({
    refundId,
    razorpayRefundId,
    status,
    failureReason
}) => {
    const allowedStatuses = [
        "pending",
        "processed",
        "failed"
    ];

    if (!allowedStatuses.includes(status)) {
        throw new Error("INVALID_REFUND_STATUS");
    }

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [refundRows] = await connection.execute(
            `SELECT
                id,
                order_id,
                payment_id,
                refund_status
             FROM refunds
             WHERE id = ?
             LIMIT 1
             FOR UPDATE`,
            [refundId]
        );

        if (refundRows.length === 0) {
            throw new Error("REFUND_NOT_FOUND");
        }

        const refund = refundRows[0];

        if (
            refund.refund_status === "processed" &&
            status !== "processed"
        ) {
            throw new Error("REFUND_ALREADY_PROCESSED");
        }

        await connection.execute(
            `UPDATE refunds
             SET
                razorpay_refund_id = COALESCE(
                    ?,
                    razorpay_refund_id
                ),
                refund_status = ?,
                failure_reason = ?
             WHERE id = ?`,
            [
                razorpayRefundId || null,
                status,
                failureReason || null,
                refundId
            ]
        );

        if (status === "processed") {
            await connection.execute(
                `UPDATE payments
                 SET payment_status = 'refunded'
                 WHERE id = ?`,
                [refund.payment_id]
            );

            await connection.execute(
                `UPDATE orders
                 SET payment_status = 'refunded'
                 WHERE id = ?`,
                [refund.order_id]
            );
        }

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
// GET CUSTOMER REFUND HISTORY
// ======================================
export const getCustomerRefundHistory = async (
    customerId,
    page = 1,
    limit = 20
) => {
    const offset = (page - 1) * limit;

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM refunds
         WHERE customer_id = ?`,
        [customerId]
    );

    const [rows] = await pool.execute(
        `SELECT
            r.id AS refund_id,
            r.order_id,
            r.payment_id,
            r.razorpay_refund_id,
            r.refund_amount,
            r.refund_status,
            r.reason,
            r.failure_reason,
            r.created_at,
            r.updated_at,
            o.order_number
         FROM refunds r
         INNER JOIN orders o
            ON r.order_id = o.id
         WHERE r.customer_id = ?
         ORDER BY r.created_at DESC
         LIMIT ? OFFSET ?`,
        [customerId, limit, offset]
    );

    const total = Number(countRows[0].total);
    return {
        refunds: rows,
        pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        }
    };
};

export const getCustomerRefundDetails = async (
    refundId,
    customerId
) => {
    const [rows] = await pool.execute(
        `SELECT
            r.id AS refund_id,
            r.order_id,
            r.payment_id,
            r.razorpay_refund_id,
            r.refund_amount,
            r.refund_status,
            r.reason,
            r.failure_reason,
            r.created_at,
            r.updated_at,
            o.order_number,
            o.order_status,
            o.payment_status AS order_payment_status,
            o.total_amount AS order_total_amount,
            p.payment_method,
            p.payment_status,
            p.currency
         FROM refunds r
         INNER JOIN orders o ON o.id = r.order_id
         INNER JOIN payments p ON p.id = r.payment_id
         WHERE r.id = ?
           AND r.customer_id = ?
         LIMIT 1`,
        [refundId, customerId]
    );

    return rows[0] || null;
};

// ======================================
// GET REFUND DETAILS FOR RAZORPAY
// ======================================
export const getRefundForProcessing = async (refundId) => {
    const [rows] = await pool.execute(
        `SELECT
            r.id AS refund_id,
            r.order_id,
            r.payment_id,
            r.customer_id,
            r.razorpay_refund_id,
            r.razorpay_request_started_at,
            r.refund_amount,
            r.refund_status,
            p.razorpay_payment_id,
            p.currency
         FROM refunds r
         INNER JOIN payments p
            ON p.id = r.payment_id
         WHERE r.id = ?
         LIMIT 1`,
        [refundId]
    );

    return rows[0] || null;
};
