import assert from "node:assert/strict";
import test from "node:test";
import pool from "../src/config/database.js";
import {
    updateDeliveryBoyAvailabilityService
} from "../src/services/deliveryBoyService.js";

const withAvailabilityMocks = async (action, { activeOrders = [] } = {}) => {
    const originalExecute = pool.execute;
    const originalGetConnection = pool.getConnection;
    const statements = [];
    let committed = false;
    let rolledBack = false;

    pool.execute = async (sql) => {
        assert.match(sql, /FROM users u/);
        return [[{
            id: 7,
            delivery_boy_id: 7,
            profile_id: 11,
            status: "active",
            email_verified: 1,
            current_latitude: null,
            current_longitude: null,
            location_updated_at: null,
            is_available: 0
        }], []];
    };
    pool.getConnection = async () => ({
        beginTransaction: async () => statements.push("BEGIN"),
        commit: async () => {
            committed = true;
            statements.push("COMMIT");
        },
        rollback: async () => {
            rolledBack = true;
            statements.push("ROLLBACK");
        },
        release: () => {},
        execute: async (sql) => {
            statements.push(sql);
            if (sql.includes("FROM users u")) {
                return [[{
                    id: 7,
                    current_latitude: null,
                    current_longitude: null,
                    location_updated_at: null
                }], []];
            }
            if (
                sql.includes("FROM delivery_boy_profiles") &&
                sql.includes("SELECT delivery_boy_id")
            ) {
                return [[{ delivery_boy_id: 7 }], []];
            }
            if (sql.includes("FROM shop_orders")) return [activeOrders, []];
            if (
                sql.includes("SELECT current_latitude, current_longitude") &&
                sql.includes("FROM delivery_boy_profiles")
            ) {
                return [[{
                    current_latitude: 19.092952,
                    current_longitude: 74.7493451
                }], []];
            }
            return [{ affectedRows: 1 }, []];
        }
    });

    try {
        await action({ statements, isCommitted: () => committed, isRolledBack: () => rolledBack });
    } finally {
        pool.execute = originalExecute;
        pool.getConnection = originalGetConnection;
    }
};

test("going online persists the initial GPS fix and availability atomically", async () => {
    await withAvailabilityMocks(async ({ statements, isCommitted, isRolledBack }) => {
        const result = await updateDeliveryBoyAvailabilityService(7, true, {
            latitude: 19.092952,
            longitude: 74.7493451,
            accuracy: 12,
            timestamp: Date.now()
        });

        const locationUpdateIndex = statements.findIndex((sql) =>
            typeof sql === "string" &&
            sql.includes("SET current_latitude = ?") &&
            sql.includes("is_available = 1")
        );
        const historyInsertIndex = statements.findIndex((sql) =>
            typeof sql === "string" &&
            sql.includes("INSERT INTO delivery_boy_location_history")
        );

        assert.equal(result, true);
        assert.equal(isCommitted(), true);
        assert.equal(isRolledBack(), false);
        assert.ok(locationUpdateIndex > statements.indexOf("BEGIN"));
        assert.ok(historyInsertIndex > locationUpdateIndex);
        assert.ok(historyInsertIndex < statements.indexOf("COMMIT"));
    });
});

test("going online with an incomplete GPS fix is rejected before database mutation", async () => {
    let connectionRequested = false;
    await withAvailabilityMocks(async () => {
        const originalGetConnection = pool.getConnection;
        pool.getConnection = async () => {
            connectionRequested = true;
            throw new Error("Unexpected availability mutation");
        };
        try {
            await assert.rejects(
                updateDeliveryBoyAvailabilityService(7, true, {
                    latitude: 19.092952
                }),
                /A recent valid GPS location is required/
            );
        } finally {
            pool.getConnection = originalGetConnection;
        }
    });
    assert.equal(connectionRequested, false);
});

test("going offline checks active deliveries and updates availability in one transaction", async () => {
    await withAvailabilityMocks(async ({ statements, isCommitted, isRolledBack }) => {
        await assert.rejects(
            updateDeliveryBoyAvailabilityService(7, false),
            (error) => error.statusCode === 409
        );

        const profileLockIndex = statements.findIndex((sql) =>
            typeof sql === "string" &&
            sql.includes("FROM delivery_boy_profiles") &&
            sql.includes("FOR UPDATE")
        );
        const activeOrderCheckIndex = statements.findIndex((sql) =>
            typeof sql === "string" && sql.includes("FROM shop_orders")
        );

        assert.ok(profileLockIndex > statements.indexOf("BEGIN"));
        assert.ok(activeOrderCheckIndex > profileLockIndex);
        assert.equal(isCommitted(), false);
        assert.equal(isRolledBack(), true);
    }, { activeOrders: [{ id: 42 }] });
});
