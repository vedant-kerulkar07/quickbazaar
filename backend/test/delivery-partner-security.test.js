import assert from "node:assert/strict";
import test from "node:test";

import {
    updateDeliveryBoyLocationService
} from "../src/services/deliveryBoyLocationService.js";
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
            accuracy: 2000
        }),
        /INVALID_GPS_ACCURACY/
    );
    await assert.rejects(
        updateDeliveryBoyLocationService({
            deliveryBoyId: 1,
            latitude: 18,
            longitude: 73,
            timestamp: "2020-01-01T00:00:00Z"
        }),
        /STALE_GPS_TIMESTAMP/
    );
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
