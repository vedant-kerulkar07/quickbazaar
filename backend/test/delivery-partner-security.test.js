import assert from "node:assert/strict";
import test from "node:test";

import pool from "../src/config/database.js";
import {
    normalizeDeliveryBoyLocation,
    updateDeliveryBoyLocationService
} from "../src/services/deliveryBoyLocationService.js";
import {
    updateDeliveryBoyAvailabilityService
} from "../src/services/deliveryBoyService.js";
import {
    updateDeliveryPartnerProfileService
} from "../src/services/deliveryBoyProfileService.js";
import {
    getDeliveryHistoryService
} from "../src/services/deliveryBoyHistoryService.js";
import {
    rejectDeliveryBoyOrderService
} from "../src/services/deliveryBoyOrderService.js";

test("GPS updates reject invalid coordinates before database access", async () => {
    await assert.rejects(
        updateDeliveryBoyLocationService({
            deliveryBoyId: 1,
            latitude: 91,
            longitude: 73
        }),
        /INVALID_LATITUDE/
    );
    await assert.rejects(
        updateDeliveryBoyLocationService({
            deliveryBoyId: 1,
            latitude: 18,
            longitude: -181
        }),
        /INVALID_LONGITUDE/
    );
});

test("GPS updates reject invalid accuracy and stale timestamps", async () => {
    await assert.rejects(
        updateDeliveryBoyLocationService({
            deliveryBoyId: 1,
            latitude: 18,
            longitude: 73,
            timestamp: Date.now()
        }),
        (error) => error.code === "GPS_ACCURACY_MISSING"
    );
    await assert.rejects(
        updateDeliveryBoyLocationService({
            deliveryBoyId: 1,
            latitude: 18,
            longitude: 73,
            accuracy: -1
        }),
        /INVALID_GPS_ACCURACY/
    );
    await assert.rejects(
        updateDeliveryBoyLocationService({
            deliveryBoyId: 1,
            latitude: 18,
            longitude: 73,
            accuracy: 50000,
            timestamp: Date.now()
        }),
        (error) => error.code === "GPS_ACCURACY_TOO_POOR"
    );
    await assert.rejects(
        updateDeliveryBoyLocationService({
            deliveryBoyId: 1,
            latitude: 18,
            longitude: 73,
            accuracy: 12,
            timestamp: "2020-01-01T00:00:00Z"
        }),
        /STALE_GPS_TIMESTAMP/
    );
    await assert.rejects(
        updateDeliveryBoyLocationService({
            deliveryBoyId: 1,
            latitude: 19.092952,
            longitude: 74.7493451,
            accuracy: 12,
            timestamp: Date.now() - 3 * 60 * 1000
        }),
        /STALE_GPS_TIMESTAMP/
    );
});

test("GPS accuracy accepts the 5000 metre boundary and rejects 5001 metres", () => {
    const timestamp = Date.now();
    assert.doesNotThrow(() => normalizeDeliveryBoyLocation({
        latitude: 19.092952,
        longitude: 74.7493451,
        accuracy: 5000,
        timestamp
    }));
    assert.throws(
        () => normalizeDeliveryBoyLocation({
            latitude: 19.092952,
            longitude: 74.7493451,
            accuracy: 5001,
            timestamp
        }),
        (error) => error.code === "GPS_ACCURACY_TOO_POOR"
    );
});

test("Ahilyanagar GPS fixes persist latitude, longitude and the fix timestamp without swapping", async () => {
    const originalGetConnection = pool.getConnection;
    const fixTime = Date.now();
    const updates = [];
    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: async (sql, values) => {
            if (
                sql.includes("AS delivery_boy_id") &&
                sql.includes("dp.current_latitude")
            ) {
                return [[{
                    delivery_boy_id: 7,
                    current_latitude: 19.092952,
                    current_longitude: 74.7493451,
                    location_updated_at: new Date(fixTime)
                }], []];
            }
            if (
                sql.includes("SELECT current_latitude, current_longitude") &&
                !sql.includes("FOR UPDATE")
            ) {
                return [[{
                    current_latitude: 19.092952,
                    current_longitude: 74.7493451
                }], []];
            }
            if (sql.includes("SELECT u.id, dp.is_available")) {
                return [[{ id: 7, is_available: 1 }], []];
            }
            if (sql.includes("SELECT current_latitude")) return [[], []];
            if (sql.includes("UPDATE delivery_boy_profiles")) {
                updates.push({ sql, values });
                return [{ affectedRows: 1 }, []];
            }
            if (sql.includes("SELECT id") && sql.includes("FROM shop_orders")) {
                return [[], []];
            }
            if (sql.includes("INSERT INTO delivery_boy_location_history")) {
                return [{ insertId: 1 }, []];
            }
            throw new Error(`Unexpected SQL in test: ${sql}`);
        }
    });

    try {
        const result = await updateDeliveryBoyLocationService({
            deliveryBoyId: 7,
            latitude: 19.092952,
            longitude: 74.7493451,
            accuracy: 12,
            timestamp: fixTime
        });

        assert.equal(result.latitude, 19.092952);
        assert.equal(result.longitude, 74.7493451);
        assert.equal(result.timestamp, new Date(fixTime).toISOString());
        assert.deepEqual(updates[0].values, [
            19.092952,
            74.7493451,
            new Date(fixTime),
            7
        ]);
    } finally {
        pool.getConnection = originalGetConnection;
    }
});

test("a stale GPS fix cannot leave a Delivery Partner online", async () => {
    const originalExecute = pool.execute;
    const writes = [];
    pool.execute = async (sql) => {
        if (sql.includes("FROM users u") && sql.includes("WHERE u.id = ?")) {
            return [[{
                delivery_boy_id: 7,
                profile_id: 9,
                status: "active",
                email_verified: 1,
                current_latitude: 19.092952,
                current_longitude: 74.7493451,
                location_updated_at: new Date(Date.now() - 121_000),
                is_available: 1
            }], []];
        }
        writes.push(sql);
        return [{ affectedRows: 1 }, []];
    };

    try {
        await assert.rejects(
            updateDeliveryBoyAvailabilityService(7, true),
            /A recent valid GPS location is required before going online/
        );
        assert.equal(writes.length, 0);
    } finally {
        pool.execute = originalExecute;
    }
});

test("missing and future GPS timestamps return precise errors", async () => {
    await assert.rejects(
        updateDeliveryBoyLocationService({
            deliveryBoyId: 1,
            latitude: 18,
            longitude: 73,
            accuracy: 12
        }),
        (error) => error.code === "GPS_TIMESTAMP_MISSING"
    );
    await assert.rejects(
        updateDeliveryBoyLocationService({
            deliveryBoyId: 1,
            latitude: 18,
            longitude: 73,
            accuracy: 12,
            timestamp: Date.now() + 60_000
        }),
        (error) => error.code === "GPS_TIMESTAMP_FUTURE"
    );
});

test("stationary heartbeat refreshes location without inserting history", async () => {
    const originalGetConnection = pool.getConnection;
    const statements = [];
    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: async (sql, values) => {
            statements.push({ sql, values });
            if (
                sql.includes("AS delivery_boy_id") &&
                sql.includes("dp.current_latitude")
            ) {
                return [[{
                    delivery_boy_id: 7,
                    current_latitude: 19.092952,
                    current_longitude: 74.7493451,
                    location_updated_at: new Date(Date.now())
                }], []];
            }
            if (sql.includes("SELECT u.id, dp.is_available")) {
                return [[{ id: 7, is_available: 1 }], []];
            }
            if (sql.includes("SELECT current_latitude")) {
                return [[{
                    current_latitude: 19.092952,
                    current_longitude: 74.7493451,
                    location_updated_at: new Date(Date.now() - 30_000)
                }], []];
            }
            if (sql.includes("UPDATE delivery_boy_profiles")) {
                return [{ affectedRows: 1 }, []];
            }
            throw new Error(`Unexpected SQL in test: ${sql}`);
        }
    });

    try {
        await updateDeliveryBoyLocationService({
            deliveryBoyId: 7,
            latitude: 19.092952,
            longitude: 74.7493451,
            accuracy: 12,
            timestamp: Date.now()
        });

        assert.equal(
            statements.some(({ sql }) => sql.includes("INSERT INTO delivery_boy_location_history")),
            false
        );
    } finally {
        pool.getConnection = originalGetConnection;
    }
});

test("out-of-order GPS timestamps are rejected with a machine-readable code", async () => {
    const originalGetConnection = pool.getConnection;
    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: async (sql) => {
            if (sql.includes("SELECT u.id, dp.is_available")) {
                return [[{ id: 7, is_available: 1 }], []];
            }
            if (sql.includes("SELECT current_latitude")) {
                return [[{
                    current_latitude: 19.092952,
                    current_longitude: 74.7493451,
                    location_updated_at: new Date(Date.now())
                }], []];
            }
            throw new Error(`Unexpected SQL in test: ${sql}`);
        }
    });

    try {
        await assert.rejects(
            updateDeliveryBoyLocationService({
                deliveryBoyId: 7,
                latitude: 19.092952,
                longitude: 74.7493451,
                accuracy: 12,
                timestamp: Date.now() - 1000
            }),
            (error) => error.code === "GPS_UPDATE_OUT_OF_ORDER"
        );
    } finally {
        pool.getConnection = originalGetConnection;
    }
});

test("profile mass assignment fields are rejected", async () => {
    await assert.rejects(
        updateDeliveryPartnerProfileService(1, {
            role: "admin",
            status: "active"
        }),
        /cannot be updated/
    );
});

test("delivery history rejects invalid pagination and filters", async () => {
    await assert.rejects(
        getDeliveryHistoryService(1, { page: 0 }),
        /Invalid page/
    );
    await assert.rejects(
        getDeliveryHistoryService(1, { status: "cancelled" }),
        /Invalid delivery status/
    );
    await assert.rejects(
        getDeliveryHistoryService(1, {
            date_from: "2026-12-24",
            date_to: "2026-12-23"
        }),
        /Start date cannot be later/
    );
});

test("assignment rejection rejects malformed order IDs", async () => {
    await assert.rejects(
        rejectDeliveryBoyOrderService(1, "invalid", null),
        /INVALID_ORDER_ID/
    );
});
