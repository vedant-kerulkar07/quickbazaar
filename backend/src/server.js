
import dotenv from "dotenv";
import app from "./app.js";
import pool from "./config/database.js";

import {
    startDeliveryAssignmentJob
} from "./jobs/deliveryAssignmentJob.js";
import {
    startDeliveryLocationRetentionJob
} from "./jobs/deliveryLocationRetentionJob.js";
import {
    startProductVerificationJob
} from "./jobs/productVerificationJob.js";

dotenv.config();

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        // Check MySQL connection
        const connection = await pool.getConnection();

        console.log("MySQL Database Connected!");
        console.log("Database:", process.env.DB_NAME);

        connection.release();

        // Start automatic delivery assignment
        startDeliveryAssignmentJob();
        startDeliveryLocationRetentionJob();
        startProductVerificationJob();

        // Start Express server
        app.listen(PORT, () => {
            console.log("QuickBazaar Server Running");
            console.log(`URL: http://localhost:${PORT}`);
            console.log(`Port: ${PORT}`);
        });

    } catch (error) {
        console.error("================================");
        console.error("Server Startup Failed!");
        console.error("Error:", error.message);
        console.error("================================");

        process.exit(1);
    }
};

startServer();
