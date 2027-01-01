import assert from "node:assert/strict";
import test from "node:test";

import pool from "../src/config/database.js";
import {
    acceptDeliveryBoyOrder,
    markDeliveryOrderAsPickedUp,
    markDeliveryOrderAsInTransit,
    markDeliveryOrderAsDelivered
} from "../src/models/deliveryBoyOrderModel.js";
import {
    updateOwnerOrderStatus
} from "../src/models/ownerOrderModel.js";

test("owner status transition is revalidated inside the database transaction", async () => {
    const originalGetConnection = pool.getConnection;
    let rolledBack = false;
    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => { rolledBack = true; },
        release: () => {},
        execute: async (sql) => {
            if (sql.includes("FROM shop_orders so") && sql.includes("FOR UPDATE")) {
                return [[{
                    id: 42,
                    order_status: "pending",
                    delivery_status: "pending",
                    delivery_boy_id: null
                }], []];
            }
            throw new Error(`Unexpected SQL: ${sql}`);
        }
    });

    try {
        await assert.rejects(
            updateOwnerOrderStatus(7, 42, "ready_for_pickup"),
            /Cannot change order status from pending to ready_for_pickup/
        );
        assert.equal(rolledBack, true);
    } finally {
        pool.getConnection = originalGetConnection;
    }
});

test("cancelled and completed orders cannot be accepted", async () => {
    const originalGetConnection = pool.getConnection;
    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: async () => [[{
            id: 42,
            delivery_boy_id: 7,
            delivery_status: "assigned",
            order_status: "cancelled"
        }], []]
    });

    try {
        await assert.rejects(
            acceptDeliveryBoyOrder(7, 42),
            /ORDER_ALREADY_FINAL/
        );
    } finally {
        pool.getConnection = originalGetConnection;
    }
});

test("duplicate acceptance and pickup requests are idempotent", async () => {
    const originalGetConnection = pool.getConnection;
    let mode = "accepted";
    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: async () => [[{
            id: 42,
            delivery_boy_id: 7,
            delivery_status: mode,
            order_status: mode === "accepted" ? "ready_for_pickup" : "out_for_delivery"
        }], []]
    });

    try {
        mode = "accepted";
        assert.equal(await acceptDeliveryBoyOrder(7, 42), true);

        mode = "picked_up";
        assert.equal(await markDeliveryOrderAsPickedUp(7, 42), true);
    } finally {
        pool.getConnection = originalGetConnection;
    }
});

test("duplicate in-transit and delivered requests are idempotent", async () => {
    const originalGetConnection = pool.getConnection;
    let mode = "in_transit";
    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: async () => [[{
            id: 42,
            delivery_boy_id: 7,
            delivery_status: mode,
            order_status: mode === "in_transit" ? "out_for_delivery" : "completed",
            order_id: 9
        }], []]
    });

    try {
        mode = "in_transit";
        assert.equal(await markDeliveryOrderAsInTransit(7, 42), true);

        mode = "delivered";
        assert.equal(await markDeliveryOrderAsDelivered(7, 42), true);
    } finally {
        pool.getConnection = originalGetConnection;
    }
});
