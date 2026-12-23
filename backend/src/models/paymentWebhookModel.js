
import pool from "../config/database.js";

// ======================================
// CLAIM WEBHOOK EVENT
// ATOMIC DUPLICATE EVENT PROTECTION
// ======================================
export const claimWebhookEvent = async ({
    eventId,
    eventType
}) => {
    const [result] = await pool.execute(
        `INSERT IGNORE INTO razorpay_webhook_events (
            event_id,
            event_type
        ) VALUES (?, ?)`,
        [eventId, eventType]
    );

    return result.affectedRows === 1;
};

// ======================================
// REMOVE WEBHOOK EVENT
// ALLOW RAZORPAY TO RETRY IF PROCESSING FAILS
// ======================================
export const removeWebhookEvent = async (eventId) => {
    const [result] = await pool.execute(
        `DELETE FROM razorpay_webhook_events
         WHERE event_id = ?`,
        [eventId]
    );

    return result.affectedRows > 0;
};
