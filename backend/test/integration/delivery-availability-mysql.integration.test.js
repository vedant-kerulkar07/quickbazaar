import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import mysql from "mysql2/promise";

import appPool from "../../src/config/database.js";
import {
    autoAssignDeliveryBoyToOrder
} from "../../src/models/deliveryAssignmentModel.js";
import {
    updateDeliveryBoyAvailabilityService
} from "../../src/services/deliveryBoyService.js";

const isLocalHost = (host) =>
    ["localhost", "127.0.0.1", "::1"].includes(
        String(host || "").trim().toLowerCase()
    );

const runMySqlIntegration =
    process.env.RUN_DELIVERY_AVAILABILITY_MYSQL_TEST === "1";

test(
    "isolated MySQL serializes duplicate order, competing order and Go Offline",
    { skip: !runMySqlIntegration },
    async () => {
        const host = process.env.DB_HOST;
        if (!isLocalHost(host)) {
            throw new Error(
                "Refusing delivery availability integration test: DB_HOST must be local."
            );
        }
        if (!process.env.DB_USER || !process.env.DB_PASSWORD) {
            throw new Error(
                "Local MySQL integration credentials are required."
            );
        }

        const port = Number(process.env.DB_PORT) || 3306;
        const database = `qb_delivery_race_${randomBytes(8).toString("hex")}`;
        const bootstrap = await mysql.createConnection({
            host,
            port,
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            ssl: false,
            allowPublicKeyRetrieval: true
        });
        let databaseCreated = false;
        let testPool;
        const originalExecute = appPool.execute;
        const originalGetConnection = appPool.getConnection;

        try {
            const [existing] = await bootstrap.execute(
                "SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = ?",
                [database]
            );
            if (existing.length > 0) {
                throw new Error("Generated MySQL test database already exists.");
            }

            await bootstrap.query(
                `CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4`
            );
            databaseCreated = true;
            testPool = mysql.createPool({
                host,
                port,
                user: process.env.DB_USER,
                password: process.env.DB_PASSWORD,
                database,
                waitForConnections: true,
                connectionLimit: 6,
                queueLimit: 0,
                allowPublicKeyRetrieval: true
            });

            const schema = [
                `CREATE TABLE users (
                    id BIGINT UNSIGNED PRIMARY KEY,
                    full_name VARCHAR(100) NOT NULL,
                    email VARCHAR(150) NOT NULL,
                    phone VARCHAR(20) NOT NULL,
                    role VARCHAR(30) NOT NULL,
                    status VARCHAR(30) NOT NULL,
                    email_verified BOOLEAN NOT NULL,
                    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                ) ENGINE=InnoDB`,
                `CREATE TABLE delivery_boy_profiles (
                    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                    delivery_boy_id BIGINT UNSIGNED NOT NULL UNIQUE,
                    vehicle_type VARCHAR(30) NULL,
                    vehicle_number VARCHAR(50) NULL,
                    driving_license_number VARCHAR(80) NULL,
                    profile_image VARCHAR(255) NULL,
                    current_latitude DECIMAL(10,7) NULL,
                    current_longitude DECIMAL(10,7) NULL,
                    location_updated_at DATETIME NULL,
                    is_available BOOLEAN NOT NULL DEFAULT FALSE
                ) ENGINE=InnoDB`,
                `CREATE TABLE shops (
                    id BIGINT UNSIGNED PRIMARY KEY,
                    shop_name VARCHAR(150) NOT NULL,
                    latitude DECIMAL(10,7) NOT NULL,
                    longitude DECIMAL(10,7) NOT NULL
                ) ENGINE=InnoDB`,
                `CREATE TABLE shop_orders (
                    id BIGINT UNSIGNED PRIMARY KEY,
                    shop_id BIGINT UNSIGNED NOT NULL,
                    order_status VARCHAR(40) NOT NULL,
                    delivery_status VARCHAR(40) NOT NULL,
                    delivery_boy_id BIGINT UNSIGNED NULL,
                    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    notes TEXT NULL,
                    KEY idx_test_active_delivery (delivery_boy_id, delivery_status)
                ) ENGINE=InnoDB`,
                `CREATE TABLE delivery_assignment_history (
                    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                    shop_order_id BIGINT UNSIGNED NOT NULL,
                    delivery_boy_id BIGINT UNSIGNED NOT NULL,
                    assignment_status VARCHAR(40) NOT NULL
                ) ENGINE=InnoDB`
            ];
            for (const statement of schema) {
                await testPool.execute(statement);
            }

            await testPool.execute(
                `INSERT INTO users (
                    id, full_name, email, phone, role, status, email_verified
                 ) VALUES (7, 'Test Partner', 'partner@example.test',
                           '1234567890', 'delivery_boy', 'active', 1)`
            );
            await testPool.execute(
                `INSERT INTO delivery_boy_profiles (
                    delivery_boy_id, vehicle_type, current_latitude,
                    current_longitude, location_updated_at, is_available
                 ) VALUES (7, 'bike', 19.092952, 74.7493451,
                           CURRENT_TIMESTAMP, 1)`
            );
            await testPool.execute(
                `INSERT INTO shops (id, shop_name, latitude, longitude)
                 VALUES (9, 'Test Shop', 19.092952, 74.7493451)`
            );
            await testPool.execute(
                `INSERT INTO shop_orders (
                    id, shop_id, order_status, delivery_status
                 ) VALUES (42, 9, 'ready_for_pickup', 'pending')`
            );
            await testPool.execute(
                `INSERT INTO shop_orders (
                    id, shop_id, order_status, delivery_status
                 ) VALUES (43, 9, 'ready_for_pickup', 'pending')`
            );

            appPool.execute = testPool.execute.bind(testPool);
            appPool.getConnection = testPool.getConnection.bind(testPool);

            let releaseStart;
            const start = new Promise((resolve) => {
                releaseStart = resolve;
            });
            const assignmentOne = (async () => {
                await start;
                return autoAssignDeliveryBoyToOrder(42);
            })();
            const duplicateAssignment = (async () => {
                await start;
                return autoAssignDeliveryBoyToOrder(42);
            })();
            const secondOrderAssignment = (async () => {
                await start;
                return autoAssignDeliveryBoyToOrder(43);
            })();
            const offline = (async () => {
                await start;
                try {
                    await updateDeliveryBoyAvailabilityService(7, false);
                    return "offline";
                } catch (error) {
                    if (error.statusCode === 409) return "active_delivery_conflict";
                    throw error;
                }
            })();

            releaseStart();
            const [
                assignedPartnerOne,
                duplicateResult,
                secondOrderResult,
                offlineResult
            ] = await Promise.all([
                assignmentOne,
                duplicateAssignment,
                secondOrderAssignment,
                offline
            ]);
            const [[partnerState]] = await testPool.execute(
                `SELECT dp.is_available,
                        COUNT(so.id) AS active_deliveries
                 FROM delivery_boy_profiles dp
                 LEFT JOIN shop_orders so
                   ON so.delivery_boy_id = dp.delivery_boy_id
                  AND so.delivery_status IN (
                      'assigned', 'accepted', 'picked_up', 'in_transit'
                  )
                 WHERE dp.delivery_boy_id = 7
                 GROUP BY dp.delivery_boy_id, dp.is_available`
            );

            assert.equal(Number(partnerState.is_available), 0);
            const assignments = [
                assignedPartnerOne,
                duplicateResult,
                secondOrderResult
            ].filter(Boolean);
            assert.ok(assignments.length <= 1);
            if (assignments.length === 1) {
                assert.equal(offlineResult, "active_delivery_conflict");
                assert.equal(Number(partnerState.active_deliveries), 1);
            } else {
                assert.equal(offlineResult, "offline");
                assert.equal(Number(partnerState.active_deliveries), 0);
            }
        } finally {
            appPool.execute = originalExecute;
            appPool.getConnection = originalGetConnection;
            try {
                if (testPool) await testPool.end();
                if (databaseCreated) {
                    await bootstrap.query(`DROP DATABASE \`${database}\``);
                }
            } finally {
                await bootstrap.end();
            }
        }
    }
);
