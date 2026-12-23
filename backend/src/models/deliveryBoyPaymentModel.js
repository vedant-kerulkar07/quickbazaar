
import pool from "../config/database.js";

// ======================================
// GET ALL PENDING DELIVERY BOY PAYMENTS
// ======================================
export const getAllPendingDeliveryPayments = async () => {
    const [rows] = await pool.execute(
        `SELECT
            e.id AS earning_id,
            e.delivery_boy_id,
            u.full_name AS delivery_boy_name,
            u.phone AS delivery_boy_phone,
            e.shop_order_id,
            e.base_amount,
            e.distance_bonus,
            e.incentive_amount,
            e.total_amount,
            e.payment_status,
            e.created_at
         FROM delivery_boy_earnings e
         INNER JOIN users u
            ON u.id = e.delivery_boy_id
         WHERE e.payment_status = 'pending'
         ORDER BY e.created_at ASC`
    );

    return rows;
};

// ======================================
// GET ONE DELIVERY BOY PENDING PAYMENTS
// ======================================
export const getDeliveryBoyPendingPayments = async (
    deliveryBoyId
) => {
    const [rows] = await pool.execute(
        `SELECT
            id AS earning_id,
            shop_order_id,
            base_amount,
            distance_bonus,
            incentive_amount,
            total_amount,
            payment_status,
            created_at
         FROM delivery_boy_earnings
         WHERE delivery_boy_id = ?
         AND payment_status = 'pending'
         ORDER BY created_at DESC`,
        [deliveryBoyId]
    );

    return rows;
};

// ======================================
// MARK EARNING AS PAID
// ======================================
export const markDeliveryEarningAsPaid = async (
    earningId
) => {
    const [result] = await pool.execute(
        `UPDATE delivery_boy_earnings
         SET
            payment_status = 'paid',
            paid_at = CURRENT_TIMESTAMP
         WHERE id = ?
         AND payment_status = 'pending'`,
        [earningId]
    );

    return result;
};

// ======================================
// GET DELIVERY BOY PAYMENT HISTORY
// ======================================
export const getDeliveryBoyPaymentHistory = async (
    deliveryBoyId
) => {
    const [rows] = await pool.execute(
        `SELECT
            id AS earning_id,
            shop_order_id,
            base_amount,
            distance_bonus,
            incentive_amount,
            total_amount,
            payment_status,
            paid_at,
            created_at
         FROM delivery_boy_earnings
         WHERE delivery_boy_id = ?
         AND payment_status = 'paid'
         ORDER BY paid_at DESC`,
        [deliveryBoyId]
    );

    return rows;
};

// ======================================
// GET DELIVERY BOY PAYMENT SUMMARY
// ======================================
export const getDeliveryBoyPaymentSummary = async (
    deliveryBoyId
) => {
    const [rows] = await pool.execute(
        `SELECT
            COUNT(*) AS total_paid_deliveries,
            COALESCE(SUM(total_amount), 0) AS total_paid_amount,
            MAX(paid_at) AS last_payment_date
         FROM delivery_boy_earnings
         WHERE delivery_boy_id = ?
         AND payment_status = 'paid'`,
        [deliveryBoyId]
    );

    return rows[0];
};

// ======================================
// GET ALL DELIVERY BOYS PAYMENT HISTORY
// ======================================
export const getAllDeliveryBoysPaymentHistory = async () => {
    const [rows] = await pool.execute(
        `SELECT
            e.id AS earning_id,
            e.delivery_boy_id,
            u.full_name AS delivery_boy_name,
            e.shop_order_id,
            e.total_amount,
            e.payment_status,
            e.paid_at,
            e.created_at
         FROM delivery_boy_earnings e
         INNER JOIN users u
            ON u.id = e.delivery_boy_id
         WHERE e.payment_status = 'paid'
         ORDER BY e.paid_at DESC`
    );

    return rows;
};
