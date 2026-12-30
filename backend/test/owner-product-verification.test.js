import assert from "node:assert/strict";
import test from "node:test";

import pool from "../src/config/database.js";
import ownerProductRoutes from "../src/routes/ownerProductRoutes.js";
import {
    getProductByOwner,
    getProductsByOwner
} from "../src/models/productModel.js";
import {
    getOwnerProductDetailsService,
    updateOwnerProductService
} from "../src/services/productService.js";

const ownerProduct = (overrides = {}) => ({
    id: 31,
    shop_id: 8,
    category_id: 9,
    category_name: "Pantry",
    shop_name: "Local market",
    product_name: "Basmati Rice",
    slug: "basmati-rice",
    description: "Premium rice",
    price: "120.00",
    discount_price: null,
    stock_quantity: 3,
    unit: "kg",
    product_image: "/uploads/products/00000000-0000-4000-8000-000000000001.jpg",
    status: "active",
    verification_status: "CORRECTION_REQUESTED",
    verification_updated_at: "2026-12-25T10:00:00.000Z",
    verification_reasons: JSON.stringify(["Package size is unclear."]),
    verification_warnings: JSON.stringify(["Check the product label."]),
    verification_suggestions: JSON.stringify({
        name_suggestion: "Basmati rice",
        description_suggestion: "Premium long-grain rice",
        suggested_category_id: 9
    }),
    verification_instructions: "Add the package net weight to the description.",
    marketplace_eligible: 0,
    verification_revision_number: 2,
    verification_revision_hash: "a".repeat(64),
    ...overrides
});

const withPoolExecute = async (execute, action) => {
    const originalExecute = pool.execute;
    pool.execute = execute;
    try {
        return await action();
    } finally {
        pool.execute = originalExecute;
    }
};

const withPoolConnection = async (getConnection, action) => {
    const originalGetConnection = pool.getConnection;
    pool.getConnection = getConnection;
    try {
        return await action();
    } finally {
        pool.getConnection = originalGetConnection;
    }
};

test("Shop Owner product listing includes safe verification feedback and separates inventory", async () => {
    const statements = [];
    await withPoolExecute(async (sql, values) => {
        statements.push({ sql, values });
        if (sql.includes("COUNT(*)")) return [[{ total: 1 }], []];
        return [[ownerProduct()], []];
    }, async () => {
        const result = await getProductsByOwner(7, { page: 1, limit: 12 });
        const product = result.products[0];

        assert.deepEqual(statements[0].values, [7]);
        assert.match(statements[1].sql, /LEFT JOIN product_verifications pv/);
        assert.match(statements[1].sql, /s\.shop_owner_id = \?/);
        assert.equal(product.verification_status, "CORRECTION_REQUESTED");
        assert.equal(product.status, "active");
        assert.equal(product.marketplace_eligible, false);
        assert.deepEqual(product.verification_reasons, ["Package size is unclear."]);
        assert.deepEqual(product.verification_warnings, ["Check the product label."]);
        assert.deepEqual(product.verification_corrections, [{
            field: "Product details",
            instruction: "Add the package net weight to the description."
        }]);
        assert.equal(
            product.verification_instructions,
            "Add the package net weight to the description."
        );
        assert.equal(
            product.verification_suggestions.name_suggestion,
            "Basmati rice"
        );
        assert.doesNotMatch(
            statements[1].sql,
            /ai_result_json|ai_score|model_name|last_error_message|groq|prompt/i
        );
    });
});

test("Owner details are scoped to that owner and only expose correction or rejection notes", async () => {
    let query;
    await withPoolExecute(async (sql, values) => {
        query = { sql, values };
        return [[ownerProduct()], []];
    }, async () => {
        const result = await getProductByOwner(31, 7);
        assert.deepEqual(query.values, [31, 7]);
        assert.match(query.sql, /s\.shop_owner_id = \?/);
        assert.match(query.sql, /pv\.verification_status IN \('CORRECTION_REQUESTED', 'ADMIN_REJECTED'\)/);
        assert.equal(result.verification_instructions, "Add the package net weight to the description.");
    });

    await withPoolExecute(async (_sql, values) => {
        assert.deepEqual(values, [31, 8]);
        return [[], []];
    }, async () => {
        await assert.rejects(getOwnerProductDetailsService(31, 8), {
            statusCode: 404
        });
    });

    await withPoolExecute(async () => [[ownerProduct({
        verification_status: "ADMIN_APPROVED",
        verification_instructions: null,
        admin_note: "Private approval note"
    })], []], async () => {
        const approved = await getProductByOwner(31, 7);
        assert.equal(approved.verification_instructions, null);
    });
});

test("Shop Owner receives only persisted correction fields and instructions for their own product", async () => {
    const rawSuggestion = {
        name_suggestion: "",
        description_suggestion: "",
        suggested_category_id: 0,
        correction_instructions: [{
            field: "Product image",
            instruction: "Please upload a clear image of the correct product.",
            issue_type: "WRONG_PRODUCT_IMAGE",
            confidence: 0.96
        }]
    };
    let query;
    await withPoolExecute(async (sql, values) => {
        query = { sql, values };
        return [[ownerProduct({
            verification_suggestions: JSON.stringify(rawSuggestion),
            verification_instructions: null
        })], []];
    }, async () => {
        const product = await getProductByOwner(31, 7);
        assert.deepEqual(query.values, [31, 7]);
        assert.match(query.sql, /s\.shop_owner_id = \?/);
        assert.deepEqual(product.verification_corrections, [{
            field: "Product image",
            instruction: "Please upload a clear image of the correct product."
        }]);
        assert.deepEqual(product.verification_suggestions, {
            name_suggestion: "",
            description_suggestion: "",
            suggested_category_id: 0
        });
        assert.doesNotMatch(
            JSON.stringify(product),
            /confidence|issue_type|ai_result_json|model_name/i
        );
    });
});

test("Owner edit payload cannot set verification state and stock-only changes do not reverify", async () => {
    const product = ownerProduct({
        verification_status: "ADMIN_APPROVED",
        verification_instructions: null,
        verification_reasons: null,
        verification_warnings: null,
        verification_suggestions: null,
        marketplace_eligible: 1
    });
    const sqlStatements = [];
    await withPoolExecute(async (sql, values) => {
        sqlStatements.push({ sql, values });
        return [[product], []];
    }, async () => withPoolConnection(async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: async (sql, values = []) => {
            sqlStatements.push({ sql, values });
            if (sql.includes("SELECT p.*")) return [[product], []];
            if (sql.includes("FROM categories")) return [[{ id: 9 }], []];
            if (sql.includes("UPDATE products p")) return [{ affectedRows: 1 }, []];
            throw new Error(`Unexpected SQL in owner update test: ${sql}`);
        }
    }), async () => {
        const result = await updateOwnerProductService(31, 7, {
            shop_id: 8,
            category_id: 9,
            product_name: "Basmati Rice",
            slug: "basmati-rice",
            description: "Premium rice",
            price: "120.00",
            discount_price: null,
            stock_quantity: 20,
            unit: "kg",
            product_image: "/uploads/products/00000000-0000-4000-8000-000000000001.jpg",
            verification_status: "ADMIN_APPROVED",
            ai_score: 1,
            ai_result_json: { recommendation: "AUTO_APPROVE" },
            admin_decision: "ADMIN_APPROVED",
            admin_id: 999,
            decided_at: "2026-01-01"
        });

        assert.equal(result.verification_restarted, false);
        assert.equal(result.correction_resubmitted, false);
        assert.ok(sqlStatements.some(({ sql }) => sql.includes("UPDATE products p")));
        assert.ok(sqlStatements.every(({ sql }) =>
            !/SET\s+verification_status|SET\s+ai_score|SET\s+admin_decision|SET\s+admin_id/i.test(sql)
        ));
        assert.ok(sqlStatements.every(({ sql }) =>
            !/INSERT INTO product_verification_jobs/i.test(sql)
        ));
    }));
});

test("Correcting an Admin-requested revision reports resubmission while rejection blocks important edits", async () => {
    const correction = ownerProduct();
    const statementLog = [];
    await withPoolExecute(async () => [[correction], []], async () =>
        withPoolConnection(async () => ({
            beginTransaction: async () => {},
            commit: async () => {},
            rollback: async () => {},
            release: () => {},
            execute: async (sql, values = []) => {
                statementLog.push({ sql, values });
                if (sql.includes("SELECT p.*")) return [[correction], []];
                if (sql.includes("FROM categories")) return [[{ id: 9 }], []];
                if (sql.includes("FROM product_verification_jobs")) return [[{ id: 71 }], []];
                if (sql.includes("FROM product_verifications")) {
                    return [[{ id: 61, revision_number: 2 }], []];
                }
                return [{ affectedRows: 1 }, []];
            }
        }), async () => {
            const result = await updateOwnerProductService(31, 7, {
                shop_id: 8,
                category_id: 9,
                product_name: "Basmati Rice",
                slug: "basmati-rice",
                description: "Premium rice with net weight 1 kg",
                price: "120.00",
                discount_price: null,
                stock_quantity: 3,
                unit: "kg",
                product_image: "/uploads/products/00000000-0000-4000-8000-000000000001.jpg"
            });
            assert.equal(result.verification_restarted, true);
            assert.equal(result.correction_resubmitted, true);
            assert.ok(statementLog.some(({ sql }) =>
                sql.includes("INSERT INTO product_verification_history")
            ));
            assert.ok(statementLog.some(({ sql }) =>
                sql.includes("UPDATE product_verification_jobs")
            ));
        })
    );

    let connectionRequested = false;
    await withPoolExecute(async () => [[ownerProduct({
        verification_status: "ADMIN_REJECTED",
        verification_instructions: "Product rejected."
    })], []], async () =>
        withPoolConnection(async () => {
            connectionRequested = true;
            throw new Error("Rejected products must not be updated.");
        }, async () => {
            await assert.rejects(updateOwnerProductService(31, 7, {
                shop_id: 8,
                category_id: 9,
                product_name: "Different Rice",
                slug: "different-rice",
                description: "Attempted resubmission",
                price: "125.00",
                discount_price: null,
                stock_quantity: 3,
                unit: "kg",
                product_image: "/uploads/products/00000000-0000-4000-8000-000000000001.jpg"
            }), {
                statusCode: 409
            });
            assert.equal(connectionRequested, false);
        })
    );
});

test("Shop Owner product routes expose no approval, rejection, or AI retry action", () => {
    const registeredRoutes = ownerProductRoutes.stack
        .filter((layer) => layer.route)
        .flatMap((layer) =>
            Object.keys(layer.route.methods).map((method) =>
                `${method.toUpperCase()} ${layer.route.path}`
            )
        );
    assert.ok(registeredRoutes.includes("GET /"));
    assert.ok(registeredRoutes.includes("PUT /:productId"));
    assert.ok(registeredRoutes.includes("PATCH /:productId/stock"));
    assert.ok(!registeredRoutes.some((route) =>
        /approve|reject|retry/i.test(route)
    ));
});
