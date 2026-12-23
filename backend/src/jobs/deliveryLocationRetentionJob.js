import cron from "node-cron";
import pool from "../config/database.js";

export const startDeliveryLocationRetentionJob = () => {
    const retentionDays = Math.min(
        Math.max(Number.parseInt(process.env.LOCATION_HISTORY_RETENTION_DAYS || "90", 10) || 90, 7),
        365
    );

    cron.schedule("0 3 * * *", async () => {
        const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();
            await connection.execute(
                `DELETE l
                 FROM delivery_boy_location_history l
                 LEFT JOIN shop_orders so
                    ON so.id = l.shop_order_id
                 WHERE l.recorded_at <
                    DATE_SUB(CURRENT_TIMESTAMP, INTERVAL ? DAY)
                 AND (
                    l.shop_order_id IS NULL
                    OR so.delivery_status NOT IN (
                        'assigned',
                        'accepted',
                        'picked_up',
                        'in_transit'
                    )
                 )`,
                [retentionDays]
            );
            await connection.commit();
        } catch (error) {
            await connection.rollback();
            console.error("Delivery location retention job error:", error.message);
        } finally {
            connection.release();
        }
    });

    console.log(
        `Delivery location retention job started (${retentionDays} days).`
    );
};
