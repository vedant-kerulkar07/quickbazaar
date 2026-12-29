import assert from "node:assert/strict";
import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import test from "node:test";

import pool from "../src/config/database.js";
import adminRoutes from "../src/routes/adminRoutes.js";
import {
    deactivateShopDeliveryCoverageService,
    getShopDeliveryCoverageService,
    saveShopDeliveryCoverageService
} from "../src/services/shopDeliveryCoverageService.js";

const cloneMap = (map) =>
    new Map([...map.entries()].map(([key, value]) => [
        key,
        structuredClone(value)
    ]));

const restoreMap = (target, snapshot) => {
    target.clear();
    for (const [key, value] of snapshot) {
        target.set(key, structuredClone(value));
    }
};

const createCoverageDatabase = ({
    shops = new Map([
        [8, { id: 8, latitude: "18.5204000", longitude: "73.8567000" }]
    ]),
    coverage = new Map(),
    postalCodes = new Map(),
    failAfterPostalRowCount = null
} = {}) => {
    const state = { shops, coverage, postalCodes };
    const statements = [];
    let lockTail = Promise.resolve();
    let activeShopLocks = 0;
    let maximumActiveShopLocks = 0;
    let nextCoverageId = 1;

    const snapshotState = () => ({
        coverage: cloneMap(state.coverage),
        postalCodes: cloneMap(state.postalCodes)
    });

    const restoreState = (snapshot) => {
        restoreMap(state.coverage, snapshot.coverage);
        restoreMap(state.postalCodes, snapshot.postalCodes);
    };

    const acquireShopLock = async (connection) => {
        const previous = lockTail;
        let release;
        lockTail = new Promise((resolve) => {
            release = resolve;
        });
        await previous;
        activeShopLocks += 1;
        maximumActiveShopLocks = Math.max(
            maximumActiveShopLocks,
            activeShopLocks
        );
        connection.releaseShopLock = () => {
            activeShopLocks -= 1;
            release();
            connection.releaseShopLock = null;
        };
        connection.transactionSnapshot = snapshotState();
    };

    const execute = async (sql, values = []) => {
        statements.push({ sql, values });
        if (sql.includes("LEFT JOIN shop_delivery_coverage")) {
            const shop = state.shops.get(Number(values[0]));
            if (!shop) return [[], []];
            const config = state.coverage.get(Number(values[0]));
            return [[{
                shop_id: shop.id,
                coverage_id: config?.id ?? null,
                coverage_mode: config?.coverage_mode ?? null,
                delivery_radius_meters:
                    config?.delivery_radius_meters ?? null,
                is_active: config?.is_active ?? null,
                created_at: config?.created_at ?? null,
                updated_at: config?.updated_at ?? null
            }], []];
        }
        if (sql.includes("FROM shop_delivery_postal_codes")) {
            const rows = state.postalCodes.get(Number(values[0])) || [];
            return [structuredClone(rows), []];
        }
        throw new Error(`Unexpected pool SQL in coverage test: ${sql}`);
    };

    const getConnection = async () => {
        const connection = {
            transactionSnapshot: null,
            releaseShopLock: null,
            beginTransaction: async () => {},
            commit: async () => {
                connection.transactionSnapshot = null;
                connection.releaseShopLock?.();
            },
            rollback: async () => {
                if (connection.transactionSnapshot) {
                    restoreState(connection.transactionSnapshot);
                }
                connection.transactionSnapshot = null;
                connection.releaseShopLock?.();
            },
            release: () => {
                connection.releaseShopLock?.();
            },
            execute: async (sql, values = []) => {
                statements.push({ sql, values });

                if (sql.includes("LEFT JOIN shop_delivery_coverage")) {
                    const shop = state.shops.get(Number(values[0]));
                    if (!shop) return [[], []];
                    const config = state.coverage.get(Number(values[0]));
                    return [[{
                        shop_id: shop.id,
                        coverage_id: config?.id ?? null,
                        coverage_mode: config?.coverage_mode ?? null,
                        delivery_radius_meters:
                            config?.delivery_radius_meters ?? null,
                        is_active: config?.is_active ?? null,
                        created_at: config?.created_at ?? null,
                        updated_at: config?.updated_at ?? null
                    }], []];
                }
                if (
                    sql.includes("FROM shops") &&
                    sql.includes("FOR UPDATE")
                ) {
                    await acquireShopLock(connection);
                    const shop = state.shops.get(Number(values[0]));
                    return [shop ? [structuredClone(shop)] : [], []];
                }
                if (
                    sql.includes("FROM shop_delivery_coverage") &&
                    sql.includes("FOR UPDATE")
                ) {
                    const config = state.coverage.get(Number(values[0]));
                    return [config ? [{ id: config.id }] : [], []];
                }
                if (sql.includes("UPDATE shop_delivery_coverage")) {
                    const shopId = Number(values[2] ?? values[0]);
                    const current = state.coverage.get(shopId);
                    if (current) {
                        if (sql.includes("SET is_active = 0")) {
                            current.is_active = 0;
                        } else {
                            current.coverage_mode = values[0];
                            current.delivery_radius_meters = values[1];
                            current.is_active = 1;
                        }
                    }
                    return [{ affectedRows: current ? 1 : 0 }, []];
                }
                if (sql.includes("INSERT INTO shop_delivery_coverage")) {
                    const [shopId, coverageMode, radius] = values;
                    state.coverage.set(Number(shopId), {
                        id: nextCoverageId++,
                        shop_id: Number(shopId),
                        coverage_mode: coverageMode,
                        delivery_radius_meters: radius,
                        is_active: 1
                    });
                    return [{ insertId: nextCoverageId - 1 }, []];
                }
                if (sql.includes("DELETE FROM shop_delivery_postal_codes")) {
                    state.postalCodes.set(Number(values[0]), []);
                    return [{ affectedRows: 1 }, []];
                }
                if (sql.includes("INSERT INTO shop_delivery_postal_codes")) {
                    const shopId = Number(values[0]);
                    const entries = state.postalCodes.get(shopId) || [];
                    let inserted = 0;
                    for (let index = 0; index < values.length; index += 3) {
                        entries.push({
                            postal_code: values[index + 1],
                            is_active: values[index + 2]
                        });
                        inserted += 1;
                        if (inserted === failAfterPostalRowCount) {
                            state.postalCodes.set(shopId, entries);
                            throw new Error("Simulated postal insert failure.");
                        }
                    }
                    state.postalCodes.set(shopId, entries);
                    return [{ affectedRows: inserted }, []];
                }
                if (
                    sql.includes("SELECT postal_code") &&
                    sql.includes("is_active = 1")
                ) {
                    const rows = state.postalCodes.get(Number(values[0])) || [];
                    return [
                        rows.filter((postalCode) => postalCode.is_active),
                        []
                    ];
                }
                if (sql.includes("SELECT postal_code, is_active")) {
                    const rows = state.postalCodes.get(Number(values[0])) || [];
                    return [structuredClone(rows), []];
                }
                throw new Error(`Unexpected connection SQL in coverage test: ${sql}`);
            }
        };
        return connection;
    };

    return {
        state,
        statements,
        execute,
        getConnection,
        get maximumActiveShopLocks() {
            return maximumActiveShopLocks;
        }
    };
};

const withDatabase = async (database, action) => {
    const originalExecute = pool.execute;
    const originalGetConnection = pool.getConnection;
    pool.execute = database.execute;
    pool.getConnection = database.getConnection;
    try {
        return await action();
    } finally {
        pool.execute = originalExecute;
        pool.getConnection = originalGetConnection;
    }
};

test("postal, radius, and combined coverage save valid configurations", async () => {
    const database = createCoverageDatabase();
    await withDatabase(database, async () => {
        const postal = await saveShopDeliveryCoverageService(8, {
            coverage_mode: "postal",
            postal_codes: [
                { postal_code: " 411001 ", is_active: true }
            ]
        });
        assert.deepEqual(database.state.postalCodes.get(8), [
            { postal_code: "411001", is_active: 1 }
        ]);
        assert.equal(postal.coverage.coverage_mode, "postal");
        assert.equal(postal.coverage.delivery_radius_meters, null);
        assert.deepEqual(postal.coverage.postal_codes, [
            { postal_code: "411001", is_active: true }
        ]);

        const radius = await saveShopDeliveryCoverageService(8, {
            coverage_mode: "radius",
            delivery_radius_meters: 2500
        });
        assert.equal(radius.coverage.coverage_mode, "radius");
        assert.deepEqual(radius.coverage.postal_codes, []);

        const combined = await saveShopDeliveryCoverageService(8, {
            coverage_mode: "combined",
            delivery_radius_meters: 5000,
            postal_codes: [
                { postal_code: "411002" },
                { postal_code: "411003", is_active: false }
            ]
        });
        assert.equal(combined.coverage.coverage_mode, "combined");
        assert.equal(combined.coverage.postal_codes.length, 2);
        assert.equal(combined.coverage.postal_codes[1].is_active, false);
    });
});

test("postal and combined modes reject missing or inactive-only postal codes", async () => {
    const database = createCoverageDatabase();
    await withDatabase(database, async () => {
        await assert.rejects(
            saveShopDeliveryCoverageService(8, {
                coverage_mode: "postal"
            }),
            /at least one active postal code/
        );
        await assert.rejects(
            saveShopDeliveryCoverageService(8, {
                coverage_mode: "postal",
                postal_codes: [
                    { postal_code: "411001", is_active: false }
                ]
            }),
            /at least one active postal code/
        );
        await assert.rejects(
            saveShopDeliveryCoverageService(8, {
                coverage_mode: "combined",
                delivery_radius_meters: 1000,
                postal_codes: []
            }),
            /at least one active postal code/
        );
        assert.equal(database.statements.length, 0);
    });
});

test("coverage rejects duplicate normalized postal codes and invalid radius", async () => {
    const database = createCoverageDatabase();
    await withDatabase(database, async () => {
        await assert.rejects(
            saveShopDeliveryCoverageService(8, {
                coverage_mode: "postal",
                postal_codes: [
                    { postal_code: "411001" },
                    { postal_code: " 411001 " }
                ]
            }),
            /Duplicate postal codes/
        );

        for (const radius of [0, -1, 1000001, 1.5, "1000"]) {
            await assert.rejects(
                saveShopDeliveryCoverageService(8, {
                    coverage_mode: "radius",
                    delivery_radius_meters: radius
                }),
                /Delivery radius/
            );
        }
        assert.equal(database.statements.length, 0);
    });
});

test("radius modes require valid shop coordinates and unknown shops return 404", async () => {
    const noLatitude = createCoverageDatabase({
        shops: new Map([
            [8, { id: 8, latitude: null, longitude: "73.8567" }]
        ])
    });
    await withDatabase(noLatitude, async () => {
        await assert.rejects(
            saveShopDeliveryCoverageService(8, {
                coverage_mode: "radius",
                delivery_radius_meters: 1000
            }),
            /valid latitude and longitude/
        );
    });

    const invalidLongitude = createCoverageDatabase({
        shops: new Map([
            [8, { id: 8, latitude: "18.52", longitude: "181" }]
        ])
    });
    await withDatabase(invalidLongitude, async () => {
        await assert.rejects(
            saveShopDeliveryCoverageService(8, {
                coverage_mode: "combined",
                delivery_radius_meters: 1000,
                postal_codes: [{ postal_code: "411001" }]
            }),
            /valid latitude and longitude/
        );
    });

    const database = createCoverageDatabase();
    await withDatabase(database, async () => {
        await assert.rejects(
            saveShopDeliveryCoverageService(99, {
                coverage_mode: "postal",
                postal_codes: [{ postal_code: "411001" }]
            }),
            { statusCode: 404 }
        );
    });
});

test("deactivation preserves configuration and unconfigured shops remain unconfigured", async () => {
    const database = createCoverageDatabase({
        coverage: new Map([[
            8,
            {
                id: 1,
                shop_id: 8,
                coverage_mode: "postal",
                delivery_radius_meters: null,
                is_active: 1
            }
        ]]),
        postalCodes: new Map([[
            8,
            [{ postal_code: "411001", is_active: 1 }]
        ]])
    });

    await withDatabase(database, async () => {
        const deactivated = await deactivateShopDeliveryCoverageService(8);
        assert.equal(deactivated.configured, true);
        assert.equal(deactivated.coverage.is_active, false);
        assert.equal(deactivated.coverage.postal_codes.length, 1);

        const unconfigured = await getShopDeliveryCoverageService(8);
        assert.equal(unconfigured.configured, true);
        assert.equal(unconfigured.coverage.is_active, false);

        const unknown = await assert.rejects(
            deactivateShopDeliveryCoverageService(99),
            { statusCode: 404 }
        );
        assert.equal(unknown, undefined);
    });

    const unconfiguredDatabase = createCoverageDatabase();
    await withDatabase(unconfiguredDatabase, async () => {
        const result = await getShopDeliveryCoverageService(8);
        assert.deepEqual(result, {
            shop_id: 8,
            configured: false,
            coverage: null
        });
        const deactivated = await deactivateShopDeliveryCoverageService(8);
        assert.equal(deactivated.configured, false);
    });
});

test("failed postal insert rolls back coverage updates and postal rows", async () => {
    const originalCoverage = {
        id: 3,
        shop_id: 8,
        coverage_mode: "postal",
        delivery_radius_meters: null,
        is_active: 1
    };
    const database = createCoverageDatabase({
        coverage: new Map([[8, structuredClone(originalCoverage)]]),
        postalCodes: new Map([[
            8,
            [{ postal_code: "411001", is_active: 1 }]
        ]]),
        failAfterPostalRowCount: 1
    });

    await withDatabase(database, async () => {
        await assert.rejects(
            saveShopDeliveryCoverageService(8, {
                coverage_mode: "combined",
                delivery_radius_meters: 3000,
                postal_codes: [
                    { postal_code: "411002" },
                    { postal_code: "411003" }
                ]
            }),
            /Simulated postal insert failure/
        );
    });

    assert.deepEqual(database.state.coverage.get(8), originalCoverage);
    assert.deepEqual(database.state.postalCodes.get(8), [
        { postal_code: "411001", is_active: 1 }
    ]);
});

test("concurrent coverage updates serialize on the locked shop row", async () => {
    const database = createCoverageDatabase();
    await withDatabase(database, async () => {
        const [first, second] = await Promise.all([
            saveShopDeliveryCoverageService(8, {
                coverage_mode: "radius",
                delivery_radius_meters: 1000
            }),
            saveShopDeliveryCoverageService(8, {
                coverage_mode: "radius",
                delivery_radius_meters: 2000
            })
        ]);
        assert.equal(first.configured, true);
        assert.equal(second.configured, true);
        assert.equal(database.maximumActiveShopLocks, 1);
        assert.equal(
            database.state.coverage.get(8).delivery_radius_meters,
            2000
        );
    });
});

test("coverage endpoints require the existing admin authorization", async (t) => {
    const originalSecret = process.env.JWT_SECRET;
    const originalExecute = pool.execute;
    const originalGetConnection = pool.getConnection;
    process.env.JWT_SECRET = "shop-delivery-coverage-test-secret";
    let coverageQueries = 0;
    pool.execute = async (sql, values = []) => {
        if (sql.includes("FROM users") && sql.includes("WHERE id = ?")) {
            const userId = Number(values[0]);
            const rolesById = {
                7: "admin",
                11: "customer",
                12: "shop_owner"
            };
            return [[{
                id: userId,
                role: rolesById[userId],
                status: "active",
                email_verified: 1
            }], []];
        }
        if (sql.includes("LEFT JOIN shop_delivery_coverage")) {
            coverageQueries += 1;
            return [[], []];
        }
        throw new Error(`Unexpected route test query: ${sql}`);
    };

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use("/api/admin", adminRoutes);
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    t.after(async () => {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
        pool.execute = originalExecute;
        pool.getConnection = originalGetConnection;
        if (originalSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = originalSecret;
    });

    const url = `http://127.0.0.1:${server.address().port}/api/admin/shops/8/delivery-coverage`;
    const unauthenticated = await fetch(url);
    assert.equal(unauthenticated.status, 401);

    for (const [userId, role] of [[11, "customer"], [12, "shop_owner"]]) {
        const token = jwt.sign(
            { user_id: userId, role },
            process.env.JWT_SECRET
        );
        const response = await fetch(url, {
            headers: { Cookie: `qb_token=${token}` }
        });
        assert.equal(response.status, 403);
    }
    assert.equal(coverageQueries, 0);

    const adminToken = jwt.sign(
        { user_id: 7, role: "admin" },
        process.env.JWT_SECRET
    );
    const adminResponse = await fetch(url, {
        headers: { Cookie: `qb_token=${adminToken}` }
    });
    assert.equal(adminResponse.status, 404);
    assert.equal(coverageQueries, 1);

    const publicResponse = await fetch(
        `http://127.0.0.1:${server.address().port}/api/shops/8/delivery-coverage`
    );
    assert.equal(publicResponse.status, 404);
});
