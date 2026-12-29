import assert from "node:assert/strict";
import test from "node:test";

import pool from "../src/config/database.js";
import {
    getCustomerProductDetailsService,
    getCustomerProductsService
} from "../src/services/customerProductService.js";
import {
    buildShopCoveragePredicate
} from "../src/utils/shopCoverageSql.js";

const withPoolExecute = async (execute, action) => {
    const originalExecute = pool.execute;
    pool.execute = execute;
    try {
        return await action();
    } finally {
        pool.execute = originalExecute;
    }
};

const withCoverageFlag = async (value, action) => {
    const originalValue =
        process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED;
    if (value === undefined) {
        delete process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED;
    } else {
        process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED = value;
    }

    try {
        return await action();
    } finally {
        if (originalValue === undefined) {
            delete process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED;
        } else {
            process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED =
                originalValue;
        }
    }
};

test("flag-disabled product discovery keeps the legacy query path", async () => {
    const statements = [];
    await withCoverageFlag("false", () =>
        withPoolExecute(async (sql, values) => {
            statements.push({ sql, values });
            return sql.includes("COUNT(*)")
                ? [[{ total: 0 }], []]
                : [[], []];
        }, async () => {
            await getCustomerProductsService({
                search: "tea",
                page: 1,
                limit: 10
            });
        })
    );

    assert.equal(statements.length, 2);
    assert.ok(statements.every(({ sql }) =>
        !sql.includes("shop_delivery_coverage")
    ));
    assert.ok(statements.every(({ sql }) =>
        sql.includes("INNER JOIN product_verifications pv")
    ));
});

test("coverage discovery validates address ownership and filters before count and pagination", async () => {
    const statements = [];
    const result = await withCoverageFlag("true", () =>
        withPoolExecute(async (sql, values) => {
            statements.push({ sql, values });
            if (sql.includes("FROM customer_addresses")) {
                return [[{
                    id: 45,
                    postal_code: "411001",
                    latitude: "18.5204",
                    longitude: "73.8567"
                }], []];
            }
            if (sql.includes("COUNT(*)")) {
                return [[{ total: 3 }], []];
            }
            return [[{ product_id: 17 }], []];
        }, () => getCustomerProductsService({
            customerId: 14,
            addressId: "45",
            search: "tea",
            categoryId: "9",
            minPrice: "5",
            maxPrice: "50",
            sort: "price_low",
            page: 2,
            limit: 10
        }))
    );

    assert.equal(statements.length, 3);
    assert.deepEqual(statements[0].values, [14, 45]);
    assert.match(statements[0].sql, /customer_id\s*=\s*\?/);
    const countWhere = statements[1].sql.match(/WHERE ([\s\S]*)$/)?.[1];
    const productsWhere = statements[2].sql.match(
        /WHERE ([\s\S]*?)\s+ORDER BY/
    )?.[1];
    assert.equal(countWhere?.trim(), productsWhere?.trim());

    for (const { sql } of statements.slice(1)) {
        assert.match(sql, /FROM shop_delivery_coverage sc/);
        assert.match(sql, /GROUP BY sc\.shop_id/);
        assert.match(sql, /sc\.is_active = 1/);
        assert.match(sql, /sc\.coverage_mode = 'postal'/);
        assert.match(sql, /sc\.coverage_mode = 'radius'/);
        assert.match(sql, /sc\.coverage_mode = 'combined'/);
        assert.match(sql, /coverage_postal\.is_active = 1/);
        assert.match(sql, /ST_Distance_Sphere/);
        assert.match(sql, /p\.status = 'active'/);
        assert.match(sql, /p\.stock_quantity > 0/);
        assert.match(sql, /s\.status = 'active'/);
        assert.match(sql, /pv\.revision_number = p\.verification_revision_number/);
        assert.doesNotMatch(sql, /s\.postal_code/);
        assert.doesNotMatch(sql, /accepting_orders|availability_mode|opening_hours/i);
    }
    assert.deepEqual(statements[2].values.slice(-2), [10, 10]);
    assert.match(
        statements[2].sql,
        /ORDER BY COALESCE\(p\.discount_price, p\.price\) ASC, p\.id DESC/
    );
    assert.equal(result.pagination.total, 3);
    assert.deepEqual(result.products, [{ product_id: 17 }]);
});

test("another customer cannot use an address and no product query follows", async () => {
    const statements = [];
    await withCoverageFlag("true", () =>
        withPoolExecute(async (sql, values) => {
            statements.push({ sql, values });
            return [[], []];
        }, async () => {
            await assert.rejects(
                getCustomerProductsService({
                    customerId: 8,
                    addressId: 45
                }),
                (error) =>
                    error.statusCode === 404 &&
                    error.message === "Address not found."
            );
        })
    );

    assert.equal(statements.length, 1);
    assert.deepEqual(statements[0].values, [8, 45]);
    assert.match(statements[0].sql, /customer_id\s*=\s*\?/);
});

test("direct product details also require the owned address coverage predicate", async () => {
    const statements = [];
    const product = await withCoverageFlag("true", () =>
        withPoolExecute(async (sql, values) => {
            statements.push({ sql, values });
            if (sql.includes("FROM customer_addresses")) {
                return [[{
                    id: 45,
                    postal_code: "411001",
                    latitude: "18.5",
                    longitude: "73.8"
                }], []];
            }
            if (sql.includes("FROM products p")) {
                return [[{ product_id: 17 }], []];
            }
            if (sql.includes("FROM product_images")) {
                return [[], []];
            }
            throw new Error(`Unexpected SQL in test: ${sql}`);
        }, () => getCustomerProductDetailsService(17, {
            customerId: 14,
            addressId: 45
        }))
    );

    assert.equal(statements.length, 3);
    assert.deepEqual(statements[0].values, [14, 45]);
    assert.match(statements[1].sql, /FROM shop_delivery_coverage sc/);
    assert.match(statements[1].sql, /sc\.is_active = 1/);
    assert.match(statements[1].sql, /pv\.revision_hash = p\.verification_revision_hash/);
    assert.deepEqual(statements[1].values, [
        "411001",
        73.8,
        18.5,
        "411001",
        73.8,
        18.5,
        17
    ]);
    assert.deepEqual(product, { product_id: 17, images: [] });
});

test("client coordinates are rejected instead of trusted", async () => {
    let queries = 0;
    await withCoverageFlag("true", () =>
        withPoolExecute(async () => {
            queries += 1;
            return [[], []];
        }, async () => {
            await assert.rejects(
                getCustomerProductsService({
                    customerId: 8,
                    addressId: 45,
                    latitude: 18.5,
                    longitude: 73.8
                }),
                /owned saved address/
            );
        })
    );
    assert.equal(queries, 0);
});

test("postal coverage can be evaluated without coordinates, while radius and combined cannot", () => {
    const withoutCoordinates = buildShopCoveragePredicate({
        postalCode: "411001",
        latitude: null,
        longitude: null
    });
    assert.match(withoutCoordinates.sql, /coverage_mode = 'postal'/);
    assert.match(withoutCoordinates.sql, /coverage_mode = 'radius' AND 0 = 1/);
    assert.match(withoutCoordinates.sql, /coverage_mode = 'combined'/);
    assert.match(withoutCoordinates.sql, /AND 0 = 1/);
    assert.deepEqual(withoutCoordinates.values, ["411001", "411001"]);

    const withCoordinates = buildShopCoveragePredicate({
        postalCode: "411001",
        latitude: 18.5,
        longitude: 73.8
    });
    assert.match(withCoordinates.sql, /ST_Distance_Sphere/);
    assert.deepEqual(withCoordinates.values, [
        "411001",
        73.8,
        18.5,
        "411001",
        73.8,
        18.5
    ]);
});

test("invalid saved coordinates cannot match radius or combined coverage", async () => {
    const statements = [];
    await withCoverageFlag("true", () =>
        withPoolExecute(async (sql, values) => {
            statements.push({ sql, values });
            if (sql.includes("FROM customer_addresses")) {
                return [[{
                    id: 45,
                    postal_code: "411001",
                    latitude: "999",
                    longitude: "73.8"
                }], []];
            }
            return sql.includes("COUNT(*)")
                ? [[{ total: 0 }], []]
                : [[], []];
        }, () => getCustomerProductsService({
            customerId: 14,
            addressId: 45
        }))
    );

    assert.equal(statements.length, 3);
    for (const { sql } of statements.slice(1)) {
        assert.match(sql, /coverage_mode = 'postal'/);
        assert.match(sql, /coverage_mode = 'radius' AND 0 = 1/);
        assert.match(sql, /coverage_mode = 'combined'[\s\S]*AND 0 = 1/);
        assert.doesNotMatch(sql, /ST_Distance_Sphere/);
    }
});
