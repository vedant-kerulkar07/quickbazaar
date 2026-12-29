import assert from "node:assert/strict";
import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import test from "node:test";

import pool from "../src/config/database.js";
import shopRoutes from "../src/routes/shopRoutes.js";
import { getCustomerShopsService } from "../src/services/customerShopService.js";

const withFlag = async (value, action) => {
    const original = process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED;
    if (value === undefined) {
        delete process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED;
    } else {
        process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED = value;
    }

    try {
        return await action();
    } finally {
        if (original === undefined) {
            delete process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED;
        } else {
            process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED = original;
        }
    }
};

const withPoolExecute = async (execute, action) => {
    const originalExecute = pool.execute;
    pool.execute = execute;
    try {
        return await action();
    } finally {
        pool.execute = originalExecute;
    }
};

const createDiscoveryShops = () => [
    {
        shop_id: 21,
        shop_name: "Closed and serviceable",
        slug: "closed-serviceable",
        city: "Pune",
        shop_status: "active",
        coverage_match: 1,
        availability_mode: "force_closed",
        accepting_orders: 1,
        temporary_closed_until: null,
        timezone: "Asia/Kolkata",
        distance_meters: null,
        phone: "9000000001"
    },
    {
        shop_id: 22,
        shop_name: "Orders paused",
        slug: "orders-paused",
        city: "Pune",
        shop_status: "active",
        coverage_match: 1,
        availability_mode: "force_open",
        accepting_orders: 0,
        temporary_closed_until: null,
        timezone: "Asia/Kolkata",
        distance_meters: 1200,
        phone: "9000000002"
    },
    {
        shop_id: 23,
        shop_name: "Ready shop",
        slug: "ready-shop",
        city: "Pune",
        shop_status: "active",
        coverage_match: 1,
        availability_mode: "auto",
        accepting_orders: 1,
        temporary_closed_until: null,
        timezone: "Asia/Kolkata",
        distance_meters: 850,
        phone: "9000000003"
    }
];

test("disabled coverage flag preserves the public listing without adding coverage claims", async () => {
    const calls = [];
    await withFlag(undefined, async () => {
        await withPoolExecute(async (sql, values) => {
            calls.push({ sql, values });
            if (sql.includes("COUNT(*)")) return [[{ total: 1 }], []];
            if (sql.includes("FROM shop_holidays")) return [[], []];
            if (sql.includes("FROM shop_business_hours")) return [[], []];
            if (sql.includes("FROM shops s")) return [[{
                shop_id: 9,
                shop_name: "Existing shop",
                availability_mode: "auto",
                accepting_orders: 1,
                timezone: "Asia/Kolkata"
            }], []];
            throw new Error(`Unexpected discovery SQL: ${sql}`);
        }, async () => {
            const result = await getCustomerShopsService({
                search: "Rice",
                city: "Pune",
                page: "2",
                limit: "5",
                addressId: "999",
                customerId: 7
            });

            assert.deepEqual(result.shops, [{
                shop_id: 9,
                shop_name: "Existing shop",
                availability_mode: "auto",
                accepting_orders: 1,
                timezone: "Asia/Kolkata",
                open: null
            }]);
            assert.equal(result.pagination.page, 2);
            assert.equal(calls.length, 4);
            assert.match(calls[0].sql, /FROM shops s\s+WHERE s\.status = 'active'/);
            assert.equal(calls.some(({ sql }) => sql.includes("customer_addresses")), false);
            assert.equal(calls.some(({ sql }) => sql.includes("shop_delivery_coverage")), false);
            assert.equal(Object.hasOwn(result.shops[0], "coverage_evaluated"), false);
            assert.equal(Object.hasOwn(result.shops[0], "serviceable"), false);
        });
    });
});

test("enabled discovery evaluates coverage in SQL and returns independent availability states", async () => {
    const calls = [];
    await withFlag("true", async () => {
        await withPoolExecute(async (sql, values = []) => {
            calls.push({ sql, values });

            if (sql.includes("FROM customer_addresses")) {
                assert.match(sql, /customer_id\s*=\s*\?/);
                assert.match(sql, /id\s*=\s*\?/);
                assert.deepEqual(values, [7, 42]);
                return [[{
                    id: 42,
                    postal_code: "411001",
                    latitude: "18.5204000",
                    longitude: "73.8567000"
                }], []];
            }
            if (sql.includes("COUNT(*)") && sql.includes("shop_delivery_coverage")) {
                assert.match(sql, /c\.is_active = 1/);
                assert.match(sql, /s\.status = 'active'/);
                return [[{ total: 7 }], []];
            }
            if (sql.includes("FROM shops s") && sql.includes("shop_delivery_coverage")) {
                return [createDiscoveryShops(), []];
            }
            if (sql.includes("FROM shop_holidays")) {
                return [[], []];
            }
            if (sql.includes("FROM shop_business_hours")) {
                const shopId = Number(values[0]);
                const weekday = values[values.length - 1];
                return [[{
                    shop_id: shopId,
                    day_of_week: weekday,
                    opening_time: "00:00:00",
                    closing_time: "23:59:59",
                    is_closed: 0
                }], []];
            }
            throw new Error(`Unexpected discovery SQL: ${sql}`);
        }, async () => {
            const result = await getCustomerShopsService({
                customerId: 7,
                addressId: "42",
                search: "Rice",
                city: "Pune",
                page: "2",
                limit: "3"
            });

            assert.equal(result.pagination.total, 7);
            assert.deepEqual(result.pagination, {
                total: 7,
                page: 2,
                limit: 3,
                totalPages: 3
            });
            assert.equal(result.shops.length, 3);

            const [closed, paused, ready] = result.shops;
            assert.equal(closed.active, true);
            assert.equal(closed.serviceable, true);
            assert.equal(closed.open, false);
            assert.equal(closed.accepting_orders, true);
            assert.equal(closed.can_order_instantly, false);
            assert.equal(closed.distance_meters, null);

            assert.equal(paused.open, true);
            assert.equal(paused.accepting_orders, false);
            assert.equal(paused.can_order_instantly, false);
            assert.equal(paused.distance_meters, 1200);

            assert.equal(ready.open, true);
            assert.equal(ready.accepting_orders, true);
            assert.equal(ready.can_order_instantly, true);
            assert.equal(ready.distance_meters, 850);
            assert.equal(Object.hasOwn(ready, "shop_status"), false);
            assert.equal(Object.hasOwn(ready, "customer_address"), false);

            const holidayQueries = calls.filter(({ sql }) => sql.includes("FROM shop_holidays"));
            const hoursQueries = calls.filter(({ sql }) => sql.includes("FROM shop_business_hours"));
            assert.equal(holidayQueries.length, 1);
            assert.equal(hoursQueries.length, 1);
            assert.match(hoursQueries[0].sql, /shop_id IN \(\?\)/);
            assert.equal(calls.some(({ sql }) => /FROM shops\s+WHERE id = \?/.test(sql)), false);

            const countQuery = calls.find(({ sql }) =>
                sql.includes("COUNT(*)") && sql.includes("shop_delivery_coverage")
            );
            assert.match(countQuery.sql, /LEFT JOIN shop_delivery_coverage c/);
            assert.match(countQuery.sql, /s\.status = 'active'/);
            assert.doesNotMatch(countQuery.sql, /ST_Distance_Sphere/);
            assert.deepEqual(countQuery.values, [
                "%Rice%",
                "%Rice%",
                "Pune"
            ]);
            const pageQuery = calls.find(({ sql }) =>
                sql.includes("FROM shops s") &&
                sql.includes("shop_delivery_coverage") &&
                sql.includes("LIMIT ? OFFSET ?")
            );
            assert.match(
                pageQuery.sql,
                /ORDER BY s\.created_at DESC,\s*s\.id DESC/
            );
            assert.match(pageQuery.sql, /AS coverage_match/);
            assert.match(pageQuery.sql, /postal_match\.is_active = 1/);
            assert.match(pageQuery.sql, /c\.coverage_mode = 'postal'/);
            assert.match(pageQuery.sql, /c\.coverage_mode = 'radius'/);
            assert.match(pageQuery.sql, /c\.coverage_mode = 'combined'/);
            assert.match(pageQuery.sql, /ST_Distance_Sphere/);
            assert.deepEqual(pageQuery.values.slice(-5), [
                "%Rice%",
                "%Rice%",
                "Pune",
                3,
                3
            ]);
            assert.equal(ready.coverage_evaluated, true);
        });
    });
});

test("coverage evaluation is false when an accepting shop is outside delivery coverage", async () => {
    await withFlag("true", async () => {
        await withPoolExecute(async (sql) => {
            if (sql.includes("FROM customer_addresses")) {
                return [[{
                    id: 42,
                    postal_code: "411001",
                    latitude: "18.5204",
                    longitude: "73.8567"
                }], []];
            }
            if (sql.includes("COUNT(*)")) return [[{ total: 1 }], []];
            if (sql.includes("FROM shops s") && sql.includes("shop_delivery_coverage")) {
                return [[{
                    shop_id: 24,
                    shop_name: "Outside delivery range",
                    shop_status: "active",
                    coverage_match: 0,
                    availability_mode: "force_open",
                    accepting_orders: 1,
                    timezone: "Asia/Kolkata",
                    distance_meters: 3000
                }], []];
            }
            if (sql.includes("FROM shop_holidays")) return [[], []];
            throw new Error(`Unexpected discovery SQL: ${sql}`);
        }, async () => {
            const result = await getCustomerShopsService({
                customerId: 7,
                addressId: "42"
            });
            const [shop] = result.shops;
            assert.equal(shop.coverage_evaluated, true);
            assert.equal(shop.serviceable, false);
            assert.equal(shop.accepting_orders, true);
            assert.equal(shop.can_order_instantly, false);
        });
    });
});

test("automatic opening status is unavailable when no business-hours row exists", async () => {
    await withFlag("true", async () => {
        await withPoolExecute(async (sql) => {
            if (sql.includes("FROM customer_addresses")) {
                return [[{
                    id: 42,
                    postal_code: "411001",
                    latitude: null,
                    longitude: null
                }], []];
            }
            if (sql.includes("SELECT EXISTS")) {
                return [[{ requires_coordinates: 0 }], []];
            }
            if (sql.includes("COUNT(*)")) return [[{ total: 1 }], []];
            if (sql.includes("FROM shops s") && sql.includes("shop_delivery_coverage")) {
                return [[{
                    shop_id: 25,
                    shop_name: "Unscheduled shop",
                    shop_status: "active",
                    coverage_match: 1,
                    availability_mode: "auto",
                    accepting_orders: 1,
                    timezone: "Asia/Kolkata",
                    distance_meters: null
                }], []];
            }
            if (sql.includes("FROM shop_holidays")) return [[], []];
            if (sql.includes("FROM shop_business_hours")) return [[], []];
            throw new Error(`Unexpected discovery SQL: ${sql}`);
        }, async () => {
            const result = await getCustomerShopsService({
                customerId: 7,
                addressId: "42"
            });
            assert.equal(result.shops[0].open, null);
            assert.equal(result.shops[0].can_order_instantly, false);
        });
    });
});

test("enabled discovery requires an owned address and rejects untrusted or invalid coordinates", async () => {
    let queries = 0;
    await withFlag("true", async () => {
        await withPoolExecute(async (sql, values = []) => {
            queries += 1;
            if (sql.includes("FROM customer_addresses")) {
                assert.deepEqual(values, [7, 99]);
                return [[], []];
            }
            throw new Error(`Unexpected discovery SQL: ${sql}`);
        }, async () => {
            await assert.rejects(
                getCustomerShopsService({ customerId: 7 }),
                { statusCode: 400 }
            );
            assert.equal(queries, 0);

            await assert.rejects(
                getCustomerShopsService({
                    customerId: 7,
                    addressId: 99
                }),
                { statusCode: 404 }
            );
            assert.equal(queries, 1);

            await assert.rejects(
                getCustomerShopsService({
                    customerId: 7,
                    addressId: 42,
                    latitude: 0,
                    longitude: 0
                }),
                { statusCode: 400 }
            );
            assert.equal(queries, 1);
        });
    });

    await withFlag("true", async () => {
        await withPoolExecute(async (sql) => {
            if (sql.includes("FROM customer_addresses")) {
                return [[{
                    id: 42,
                    postal_code: "411001",
                    latitude: null,
                    longitude: "73.8567000"
                }], []];
            }
            if (sql.includes("SELECT EXISTS")) {
                return [[{ requires_coordinates: 1 }], []];
            }
            throw new Error(`Unexpected discovery SQL: ${sql}`);
        }, async () => {
            await assert.rejects(
                getCustomerShopsService({
                    customerId: 7,
                    addressId: 42
                }),
                /valid coordinates/
            );
        });
    });

    await withFlag("true", async () => {
        await withPoolExecute(async (sql) => {
            if (sql.includes("FROM customer_addresses")) {
                return [[{
                    id: 42,
                    postal_code: " ",
                    latitude: null,
                    longitude: null
                }], []];
            }
            throw new Error(`Unexpected discovery SQL: ${sql}`);
        }, async () => {
            await assert.rejects(
                getCustomerShopsService({
                    customerId: 7,
                    addressId: 42
                }),
                /postal code or valid coordinates/
            );
        });
    });
});

test("postal-only discovery remains available without coordinates when no radius match needs them", async () => {
    const calls = [];
    await withFlag("true", async () => {
        await withPoolExecute(async (sql, values = []) => {
            calls.push({ sql, values });
            if (sql.includes("FROM customer_addresses")) {
                return [[{
                    id: 42,
                    postal_code: "411001",
                    latitude: null,
                    longitude: null
                }], []];
            }
            if (sql.includes("SELECT EXISTS")) {
                return [[{ requires_coordinates: 0 }], []];
            }
            if (sql.includes("COUNT(*)")) return [[{ total: 1 }], []];
            if (sql.includes("FROM shops s") && sql.includes("shop_delivery_coverage")) {
                return [[{
                    shop_id: 21,
                    shop_name: "Postal shop",
                    shop_status: "active",
                    coverage_match: 1,
                    availability_mode: "force_open",
                    accepting_orders: 1,
                    timezone: "Asia/Kolkata",
                    distance_meters: null
                }], []];
            }
            if (sql.includes("FROM shop_holidays")) return [[], []];
            throw new Error(`Unexpected discovery SQL: ${sql}`);
        }, async () => {
            const result = await getCustomerShopsService({
                customerId: 7,
                addressId: 42
            });
            assert.equal(result.pagination.total, 1);
            assert.equal(result.shops[0].serviceable, true);
            assert.equal(result.shops[0].distance_meters, null);
            const coverageQuery = calls.find(({ sql }) =>
                sql.includes("shop_delivery_coverage") &&
                sql.includes("AS coverage_match")
            );
            assert.match(coverageQuery.sql, /0 = 1/);
            assert.doesNotMatch(coverageQuery.sql, /ST_Distance_Sphere/);
        });
    });
});

test("address-aware public shop route requires an authenticated customer only while enabled", async (t) => {
    const originalSecret = process.env.JWT_SECRET;
    const originalExecute = pool.execute;
    const originalFlag = process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED;
    process.env.JWT_SECRET = "customer-shop-discovery-test-secret";
    process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED = "true";
    pool.execute = async (sql, values = []) => {
        if (sql.includes("FROM users") && sql.includes("WHERE id = ?")) {
            const userId = Number(values[0]);
            const roles = { 7: "customer", 12: "shop_owner" };
            return [[{
                id: userId,
                role: roles[userId],
                status: "active",
                email_verified: 1
            }], []];
        }
        if (sql.includes("FROM customer_addresses")) {
            return [[], []];
        }
        if (sql.includes("COUNT(*)")) return [[{ total: 0 }], []];
        return [[], []];
    };

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use("/api/shops", shopRoutes);
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    t.after(async () => {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
        pool.execute = originalExecute;
        if (originalSecret === undefined) {
            delete process.env.JWT_SECRET;
        } else {
            process.env.JWT_SECRET = originalSecret;
        }
        if (originalFlag === undefined) {
            delete process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED;
        } else {
            process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED = originalFlag;
        }
    });

    const url = `http://127.0.0.1:${server.address().port}/api/shops?addressId=99`;
    assert.equal((await fetch(url)).status, 401);

    const ownerToken = jwt.sign(
        { user_id: 12, role: "shop_owner" },
        process.env.JWT_SECRET
    );
    assert.equal((await fetch(url, {
        headers: { Cookie: `qb_token=${ownerToken}` }
    })).status, 403);

    const customerToken = jwt.sign(
        { user_id: 7, role: "customer" },
        process.env.JWT_SECRET
    );
    assert.equal((await fetch(url, {
        headers: { Cookie: `qb_token=${customerToken}` }
    })).status, 404);
});
