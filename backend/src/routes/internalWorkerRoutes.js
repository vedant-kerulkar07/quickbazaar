import express from "express";
import { authorizeInternalWorker } from "../middleware/internalWorkerAuth.js";
import {
    processProductVerificationBatch
} from "../jobs/productVerificationJob.js";
import {
    runAutomaticDeliveryAssignmentService
} from "../services/deliveryAssignmentService.js";
import pool from "../config/database.js";

const internalWorkerRoutes = express.Router();

internalWorkerRoutes.use(authorizeInternalWorker);

const runProductVerification = async (req, res) => {
    try {
        const result = await processProductVerificationBatch(
            req.query.limit
        );
        return res.status(200).json({
            success: true,
            data: result
        });
    } catch (error) {
        console.error("Product verification worker error:", {
            code: error?.code || "UNKNOWN",
            message: error instanceof Error ? error.message : "Unknown worker error"
        });
        return res.status(500).json({
            success: false,
            message: "Product verification worker failed."
        });
    }
};

internalWorkerRoutes.get("/jobs/product-verification", runProductVerification);
internalWorkerRoutes.post("/jobs/product-verification", runProductVerification);

const runDeliveryAssignment = async (_req, res) => {
    try {
        const result = await runAutomaticDeliveryAssignmentService();
        return res.status(200).json({ success: true, data: result });
    } catch (error) {
        console.error("Delivery assignment worker error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Delivery assignment worker failed."
        });
    }
};
internalWorkerRoutes.get("/jobs/delivery-assignment", runDeliveryAssignment);
internalWorkerRoutes.post("/jobs/delivery-assignment", runDeliveryAssignment);

const runLocationRetention = async (_req, res) => {
    const retentionDays = Math.min(
        Math.max(Number.parseInt(process.env.LOCATION_HISTORY_RETENTION_DAYS || "90", 10) || 90, 7),
        365
    );
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();
        const [result] = await connection.execute(
            `DELETE l
             FROM delivery_boy_location_history l
             LEFT JOIN shop_orders so
                ON so.id = l.shop_order_id
             WHERE l.recorded_at <
                DATE_SUB(CURRENT_TIMESTAMP, INTERVAL ? DAY)
             AND (
                l.shop_order_id IS NULL
                OR so.delivery_status NOT IN (
                    'assigned', 'accepted', 'picked_up', 'in_transit'
                )
             )`,
            [retentionDays]
        );
        await connection.commit();
        return res.status(200).json({
            success: true,
            data: { deleted: result.affectedRows }
        });
    } catch (error) {
        await connection.rollback();
        console.error("Delivery location retention worker error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Location retention worker failed."
        });
    } finally {
        connection.release();
    }
};

internalWorkerRoutes.get("/jobs/location-retention", runLocationRetention);
internalWorkerRoutes.post("/jobs/location-retention", runLocationRetention);

export default internalWorkerRoutes;
