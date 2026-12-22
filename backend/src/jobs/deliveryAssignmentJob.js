
import cron from "node-cron";

import {
    runAutomaticDeliveryAssignmentService
} from "../services/deliveryAssignmentService.js";

// ======================================
// AUTOMATIC DELIVERY ASSIGNMENT JOB
// RUN EVERY 30 SECONDS
// ======================================
export const startDeliveryAssignmentJob = () => {
    cron.schedule("*/30 * * * * *", async () => {
        try {
            console.log(
                "Checking orders for automatic delivery assignment..."
            );

            const result =
                await runAutomaticDeliveryAssignmentService();

            if (result.total_orders > 0) {
                console.log("Delivery assignment result:", result);
            }

        } catch (error) {
            console.error(
                "Delivery assignment job error:",
                error.message
            );
        }
    });

    console.log("Automatic delivery assignment job started.");
};
