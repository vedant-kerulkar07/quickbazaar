import assert from "node:assert/strict";
import test from "node:test";

import {
    lockAndValidateShopCoverage,
    lockOwnedDeliveryAddress
} from "../src/utils/orderCoverage.js";

const address = {
    id: 12,
    full_name: "Customer",
    phone: "9876543210",
    address_line: "1 Main Road",
    city: "Pune",
    state: "Maharashtra",
    postal_code: "411001",
    latitude: 18.52,
    longitude: 73.85
};

const shop = {
    id: 8,
    latitude: 18.53,
    longitude: 73.86
};

const coverageExecutor = ({
    coverage = {
        id: 4,
        coverage_mode: "postal",
        delivery_radius_meters: null,
        is_active: 1
    },
    postalRows = [{ postal_code: "411001", is_active: 1 }],
    distanceMeters = 100
} = {}) => ({
    execute: async (sql) => {
        if (sql.includes("FROM shop_delivery_coverage")) {
            return [coverage ? [coverage] : [], []];
        }
        if (sql.includes("FROM shop_delivery_postal_codes")) {
            return [postalRows, []];
        }
        if (sql.includes("ST_Distance_Sphere")) {
            return [[{ distance_meters: distanceMeters }], []];
        }
        throw new Error(`Unexpected SQL in coverage test: ${sql}`);
    }
});

test("delivery address locking is owner-scoped and validates saved address data", async () => {
    let capturedSql;
    let capturedValues;
    const executor = {
        execute: async (sql, values) => {
            capturedSql = sql;
            capturedValues = values;
            return [[address], []];
        }
    };

    const result = await lockOwnedDeliveryAddress(executor, 47, 12);

    assert.match(capturedSql, /WHERE customer_id = \?\s+AND id = \?/);
    assert.match(capturedSql, /FOR UPDATE/);
    assert.deepEqual(capturedValues, [47, 12]);
    assert.deepEqual(result.coordinates, { latitude: 18.52, longitude: 73.85 });
});

test("postal coverage requires an active exact postal-code match", async () => {
    await assert.doesNotReject(() =>
        lockAndValidateShopCoverage(
            coverageExecutor(),
            shop,
            address,
            { latitude: 18.52, longitude: 73.85 }
        )
    );

    await assert.rejects(
        lockAndValidateShopCoverage(
            coverageExecutor({
                postalRows: [{ postal_code: "411001", is_active: 0 }]
            }),
            shop,
            address,
            null
        ),
        /SHOP_NOT_SERVICEABLE/
    );
});

test("radius coverage checks saved coordinates against the configured limit", async () => {
    const coverage = {
        id: 4,
        coverage_mode: "radius",
        delivery_radius_meters: 500,
        is_active: 1
    };

    await assert.doesNotReject(() =>
        lockAndValidateShopCoverage(
            coverageExecutor({ coverage, distanceMeters: 500 }),
            shop,
            address,
            { latitude: 18.52, longitude: 73.85 }
        )
    );
    await assert.rejects(
        lockAndValidateShopCoverage(
            coverageExecutor({ coverage, distanceMeters: 501 }),
            shop,
            address,
            { latitude: 18.52, longitude: 73.85 }
        ),
        /SHOP_NOT_SERVICEABLE/
    );
    await assert.rejects(
        lockAndValidateShopCoverage(
            coverageExecutor({ coverage }),
            shop,
            address,
            null
        ),
        /SHOP_COVERAGE_LOCATION_MISSING/
    );
});

test("combined coverage requires both an active postal match and an in-radius address", async () => {
    const coverage = {
        id: 4,
        coverage_mode: "combined",
        delivery_radius_meters: 500,
        is_active: 1
    };
    const coordinates = { latitude: 18.52, longitude: 73.85 };

    await assert.doesNotReject(() =>
        lockAndValidateShopCoverage(
            coverageExecutor({ coverage, distanceMeters: 500 }),
            shop,
            address,
            coordinates
        )
    );
    await assert.rejects(
        lockAndValidateShopCoverage(
            coverageExecutor({
                coverage,
                postalRows: [{ postal_code: "411001", is_active: 0 }]
            }),
            shop,
            address,
            coordinates
        ),
        /SHOP_NOT_SERVICEABLE/
    );
    await assert.rejects(
        lockAndValidateShopCoverage(
            coverageExecutor({ coverage, distanceMeters: 501 }),
            shop,
            address,
            coordinates
        ),
        /SHOP_NOT_SERVICEABLE/
    );
});

test("missing and inactive coverage configuration is rejected", async () => {
    await assert.rejects(
        lockAndValidateShopCoverage(
            coverageExecutor({ coverage: null }),
            shop,
            address,
            null
        ),
        /SHOP_COVERAGE_UNCONFIGURED/
    );
    await assert.rejects(
        lockAndValidateShopCoverage(
            coverageExecutor({
                coverage: {
                    id: 4,
                    coverage_mode: "postal",
                    delivery_radius_meters: null,
                    is_active: 0
                }
            }),
            shop,
            address,
            null
        ),
        /SHOP_COVERAGE_INACTIVE/
    );
});
