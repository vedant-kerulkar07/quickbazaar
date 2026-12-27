import assert from "node:assert/strict";
import test from "node:test";
import { getOwnerOrdersService } from "../src/services/ownerOrderService.js";
import { getOwnerReportsService } from "../src/services/ownerReportService.js";
import {
    assignShopOwnerService,
    createAdminShopService,
} from "../src/services/shopService.js";
import { validateShopData } from "../src/services/ownerShopService.js";
import {
    getAdminShopOwnersService,
    getEligibleAdminShopOwnersService
} from "../src/services/adminService.js";

test("owner order filters reject malformed and reversed date ranges", async () => {
    await assert.rejects(
        getOwnerOrdersService(1, { dateFrom: "2026-02-31" }),
        /Invalid start date/
    );
    await assert.rejects(
        getOwnerOrdersService(1, {
            dateFrom: "2026-12-24",
            dateTo: "2026-12-23"
        }),
        /Start date cannot be later/
    );
});

test("owner reports reject invalid dates and reversed ranges", async () => {
    await assert.rejects(
        getOwnerReportsService(1, { date_from: "2026-13-01" }),
        /Invalid start date/
    );
    await assert.rejects(
        getOwnerReportsService(1, {
            date_from: "2026-12-24",
            date_to: "2026-12-23"
        }),
        /Start date cannot be later/
    );
});

test("admin shop actions reject invalid owner and shop input before database access", async () => {
    await assert.rejects(
        createAdminShopService({ shop_owner_id: 0 }),
        /Select an eligible Shop Owner/
    );
    await assert.rejects(
        createAdminShopService({ shop_owner_id: 1 }),
        /Shop phone and email are required/
    );
    await assert.rejects(
        assignShopOwnerService("invalid", 1),
        /Invalid shop ID/
    );
    await assert.rejects(
        assignShopOwnerService(1, "invalid"),
        /Select an eligible Shop Owner/
    );
});

test("shop location requires a valid coordinate pair", async () => {
    const shopData = validateShopData({
        shop_name: "Test Shop",
        address_line: "1 Main Road",
        city: "Pune",
        state: "Maharashtra",
        postal_code: "411001",
        latitude: 18.5204,
        longitude: 73.8567
    });

    assert.equal(shopData.latitude, 18.5204);
    assert.equal(shopData.longitude, 73.8567);

    const ahilyanagarShop = validateShopData({
        shop_name: "Udau Kirana",
        address_line: "Mukundnagar Main Road",
        city: "Ahilyanagar",
        state: "Maharashtra",
        postal_code: "414001",
        latitude: 19.111163,
        longitude: 74.7508695
    });
    assert.equal(ahilyanagarShop.latitude, 19.111163);
    assert.equal(ahilyanagarShop.longitude, 74.7508695);

    assert.throws(
        () => validateShopData({
            shop_name: "Test Shop",
            address_line: "1 Main Road",
            city: "Pune",
            state: "Maharashtra",
            postal_code: "411001"
        }),
        /latitude and longitude are required/i
    );

    assert.throws(
        () => validateShopData({
            shop_name: "Test Shop",
            address_line: "1 Main Road",
            city: "Pune",
            state: "Maharashtra",
            postal_code: "411001",
            latitude: 18.5204,
            longitude: null
        }),
        /Both latitude and longitude/
    );
});

test("Admin Shop Owner searches validate filters and pagination", async () => {
    await assert.rejects(
        getAdminShopOwnersService({ status: "unknown" }),
        /Invalid Shop Owner status/
    );
    await assert.rejects(
        getAdminShopOwnersService({ assignment: "many" }),
        /Invalid assignment filter/
    );
    await assert.rejects(
        getEligibleAdminShopOwnersService({ search: "x".repeat(101) }),
        /Invalid Shop Owner search/
    );
});
