import assert from "node:assert/strict";
import test from "node:test";

import {
    createProductRevisionHash,
    createProductRevisionSnapshot
} from "../src/utils/productRevision.js";
import { evaluateProductVerificationPolicy } from "../src/utils/productVerificationRules.js";
import { validateAiProductResult } from "../src/validators/aiProductResultValidator.js";
import pool from "../src/config/database.js";
import {
    createProduct,
    updateProduct,
    updateProductStock
} from "../src/models/productModel.js";
import { resetProductVerificationForRevision } from "../src/models/aiProductVerificationModel.js";
import {
    claimNextProductVerificationJob,
    completeProductVerificationJob,
    getProductVerificationErrorCode,
    getProductVerificationLeaseSeconds
} from "../src/jobs/productVerificationJob.js";

const validAiResult = {
    overall_score: 0.92,
    mandatory_checks: {
        name: true,
        description: true,
        category: true,
        image: true,
        quantity: true,
        price: true,
        required_fields: true,
        duplicate_risk: true,
        restricted_content: true
    },
    name_suggestion: "",
    description_suggestion: "",
    suggested_category_id: 0,
    category_match: true,
    image_assessment: {
        relevant: true,
        clear: true,
        uncertain: false,
        details: "The image clearly matches the submitted product."
    },
    quantity_assessment: {
        consistent: true,
        uncertain: false,
        details: "The unit and submitted quantity are consistent."
    },
    reasons: ["Product information is complete and consistent."],
    warnings: [],
    blocking_warnings: [],
    uncertainties: [],
    blocking_uncertainties: [],
    correction_issues: [],
    recommendation: "AUTO_APPROVE"
};

const withPoolGetConnection = async (factory, action) => {
    const originalGetConnection = pool.getConnection;
    pool.getConnection = factory;
    try {
        return await action();
    } finally {
        pool.getConnection = originalGetConnection;
    }
};

const createRevisionProduct = (overrides = {}) => ({
    id: 31,
    shop_id: 8,
    category_id: 9,
    product_name: "Basmati Rice",
    slug: "basmati-rice",
    description: "Premium rice",
    price: "120.00",
    discount_price: null,
    stock_quantity: 3,
    unit: "kg",
    product_image: "/uploads/products/00000000-0000-4000-8000-000000000001.jpg",
    ...overrides
});

test("product revision hash changes for important product edits only", () => {
    const original = {
        product_name: "Basmati Rice",
        slug: "basmati-rice",
        description: "Premium rice",
        category_id: 1,
        price: "120.00",
        discount_price: null,
        unit: "kg",
        product_image: "/uploads/products/00000000-0000-4000-8000-000000000001.jpg"
    };
    const stockOnlyChange = { ...original, stock_quantity: 25 };
    const importantChange = { ...original, description: "Premium long-grain rice" };

    assert.equal(
        createProductRevisionHash(original),
        createProductRevisionHash(stockOnlyChange)
    );
    assert.notEqual(
        createProductRevisionHash(original),
        createProductRevisionHash(importantChange)
    );
    assert.equal(createProductRevisionSnapshot(original).category_id, 1);
});

test("valid AI result passes only the configured deterministic policy", () => {
    const result = validateAiProductResult(validAiResult);
    const originalThreshold = process.env.AI_AUTO_APPROVAL_THRESHOLD;
    process.env.AI_AUTO_APPROVAL_THRESHOLD = "0.85";

    try {
        assert.equal(evaluateProductVerificationPolicy({
            aiResult: result,
            categoryId: 1,
            activeCategoryIds: [1, 2],
            duplicateRisk: false
        }).status, "AUTO_APPROVED");

        for (const checkName of Object.keys(result.mandatory_checks)) {
            assert.equal(evaluateProductVerificationPolicy({
                aiResult: {
                    ...result,
                    mandatory_checks: {
                        ...result.mandatory_checks,
                        [checkName]: false
                    }
                },
                categoryId: 1,
                activeCategoryIds: [1, 2],
                duplicateRisk: false
            }).status, "NEEDS_ADMIN_REVIEW", `${checkName} must be mandatory`);
        }

        const reviewCases = [
            {
                aiResult: { ...result, overall_score: 0.84 },
                categoryId: 1,
                activeCategoryIds: [1, 2],
                duplicateRisk: false
            },
            {
                aiResult: {
                    ...result,
                    image_assessment: {
                        ...result.image_assessment,
                        uncertain: true
                    }
                },
                categoryId: 1,
                activeCategoryIds: [1, 2],
                duplicateRisk: false
            },
            {
                aiResult: result,
                categoryId: 1,
                activeCategoryIds: [1, 2],
                duplicateRisk: true
            },
            {
                aiResult: { ...result, category_match: false },
                categoryId: 1,
                activeCategoryIds: [1, 2],
                duplicateRisk: false
            },
            {
                aiResult: { ...result, blocking_warnings: ["Unsupported claim"] },
                categoryId: 1,
                activeCategoryIds: [1, 2],
                duplicateRisk: false
            },
            {
                aiResult: {
                    ...result,
                    blocking_warnings: ["Unsupported safety claim"]
                },
                categoryId: 1,
                activeCategoryIds: [1, 2],
                duplicateRisk: false
            },
            {
                aiResult: {
                    ...result,
                    blocking_uncertainties: ["Image unclear"]
                },
                categoryId: 1,
                activeCategoryIds: [1, 2],
                duplicateRisk: false
            },
        ];

        for (const input of reviewCases) {
            const decision = evaluateProductVerificationPolicy(input);
            assert.equal(decision.status, "NEEDS_ADMIN_REVIEW");
            assert.ok(decision.reason.startsWith("Admin review required:"));
            assert.notEqual(decision.status, "ADMIN_REJECTED");
        }

        process.env.AI_AUTO_APPROVAL_THRESHOLD = "0.93";
        assert.equal(evaluateProductVerificationPolicy({
            aiResult: result,
            categoryId: 1,
            activeCategoryIds: [1, 2],
            duplicateRisk: false
        }).status, "NEEDS_ADMIN_REVIEW");
    } finally {
        if (originalThreshold === undefined) {
            delete process.env.AI_AUTO_APPROVAL_THRESHOLD;
        } else {
            process.env.AI_AUTO_APPROVAL_THRESHOLD = originalThreshold;
        }
    }
});

test("Apple with ordinary warning and uncertainty text auto-approves despite NEEDS_REVIEW", () => {
    const result = validateAiProductResult({
        ...validAiResult,
        overall_score: 0.90,
        recommendation: "NEEDS_REVIEW",
        warnings: [
            'Existing category label typo: "Fruits & Vegetabless".',
            "Currency not specified."
        ],
        uncertainties: [
            "Currency not specified; QuickBazaar uses INR.",
            'The existing category label has a spelling typo: "Fruits & Vegetabless".'
        ]
    });

    const decision = evaluateProductVerificationPolicy({
        aiResult: result,
        categoryId: 1,
        activeCategoryIds: [1, 2],
        duplicateRisk: false
    });

    assert.equal(decision.status, "AUTO_APPROVED");
    assert.ok(decision.reason.startsWith("Automatic approval:"));
});

test("low score, failed mandatory checks, and category mismatch require Admin review", () => {
    const cases = [
        { aiResult: { ...validAiResult, overall_score: 0.84 } },
        {
            aiResult: {
                ...validAiResult,
                mandatory_checks: {
                    ...validAiResult.mandatory_checks,
                    restricted_content: false
                }
            }
        },
        { aiResult: { ...validAiResult, category_match: false } }
    ];

    for (const { aiResult } of cases) {
        assert.equal(evaluateProductVerificationPolicy({
            aiResult,
            categoryId: 1,
            activeCategoryIds: [1, 2],
            duplicateRisk: false
        }).status, "NEEDS_ADMIN_REVIEW");
    }
});

test("blocking warning, serious uncertainty, unclear image, quantity uncertainty, and duplicate risk require review", () => {
    const cases = [
        {
            aiResult: {
                ...validAiResult,
                blocking_warnings: ["Suspicious product image"]
            }
        },
        {
            aiResult: {
                ...validAiResult,
                blocking_uncertainties: ["Product identity is unclear"]
            }
        },
        {
            aiResult: {
                ...validAiResult,
                image_assessment: {
                    ...validAiResult.image_assessment,
                    uncertain: true
                }
            }
        },
        {
            aiResult: {
                ...validAiResult,
                quantity_assessment: {
                    ...validAiResult.quantity_assessment,
                    uncertain: true
                }
            }
        },
        { aiResult: validAiResult, duplicateRisk: true }
    ];

    for (const { aiResult, duplicateRisk = false } of cases) {
        assert.equal(evaluateProductVerificationPolicy({
            aiResult,
            categoryId: 1,
            activeCategoryIds: [1, 2],
            duplicateRisk
        }).status, "NEEDS_ADMIN_REVIEW");
    }
});

test("APPROVE recommendation cannot bypass failed mandatory checks", () => {
    const result = validateAiProductResult({
        ...validAiResult,
        recommendation: "APPROVE",
        mandatory_checks: {
            ...validAiResult.mandatory_checks,
            price: false
        }
    });

    assert.equal(evaluateProductVerificationPolicy({
        aiResult: result,
        categoryId: 1,
        activeCategoryIds: [1, 2],
        duplicateRisk: false
    }).status, "NEEDS_ADMIN_REVIEW");
});

test("clearly fixable image, category, description, and quantity issues request correction", () => {
    const cases = [
        {
            aiResult: {
                ...validAiResult,
                mandatory_checks: {
                    ...validAiResult.mandatory_checks,
                    image: false
                },
                image_assessment: {
                    ...validAiResult.image_assessment,
                    relevant: false
                },
                correction_issues: [{
                    issue_type: "WRONG_PRODUCT_IMAGE",
                    confidence: 0.96,
                    instruction: "Your uploaded image does not match this product. Please upload a clear image of the correct product."
                }]
            },
            field: "Product image"
        },
        {
            aiResult: {
                ...validAiResult,
                category_match: false,
                correction_issues: [{
                    issue_type: "WRONG_CATEGORY",
                    confidence: 0.95,
                    instruction: "Please select the category that best matches this product."
                }]
            },
            field: "Category"
        },
        {
            aiResult: {
                ...validAiResult,
                mandatory_checks: {
                    ...validAiResult.mandatory_checks,
                    description: false,
                    required_fields: false
                },
                correction_issues: [{
                    issue_type: "MISSING_DESCRIPTION",
                    confidence: 0.94,
                    instruction: "Please add a short description of this product."
                }]
            },
            field: "Description"
        },
        {
            aiResult: {
                ...validAiResult,
                mandatory_checks: {
                    ...validAiResult.mandatory_checks,
                    quantity: false
                },
                quantity_assessment: {
                    ...validAiResult.quantity_assessment,
                    consistent: false
                },
                correction_issues: [{
                    issue_type: "QUANTITY_MISMATCH",
                    confidence: 0.93,
                    instruction: "Please check and correct the product quantity."
                }]
            },
            field: "Quantity"
        }
    ];

    for (const { aiResult, field } of cases) {
        const decision = evaluateProductVerificationPolicy({
            aiResult,
            categoryId: 1,
            activeCategoryIds: [1, 2],
            duplicateRisk: false
        });
        assert.equal(decision.status, "CORRECTION_REQUESTED");
        assert.equal(decision.corrections[0].field, field);
        assert.ok(decision.corrections[0].instruction.length <= 240);
    }
});

test("multiple fixable issues combine and uncertain or suspicious issues escalate", () => {
    const multipleCorrections = evaluateProductVerificationPolicy({
        aiResult: {
            ...validAiResult,
            mandatory_checks: {
                ...validAiResult.mandatory_checks,
                image: false,
                description: false,
                required_fields: false
            },
            image_assessment: {
                ...validAiResult.image_assessment,
                relevant: false
            },
            correction_issues: [
                {
                    issue_type: "WRONG_PRODUCT_IMAGE",
                    confidence: 0.96,
                    instruction: "Please upload a clear image of the correct product."
                },
                {
                    issue_type: "MISSING_DESCRIPTION",
                    confidence: 0.95,
                    instruction: "Please add a short product description."
                }
            ]
        },
        categoryId: 1,
        activeCategoryIds: [1, 2],
        duplicateRisk: false
    });
    assert.equal(multipleCorrections.status, "CORRECTION_REQUESTED");
    assert.deepEqual(
        multipleCorrections.corrections.map(({ field }) => field),
        ["Product image", "Description"]
    );

    for (const aiResult of [
        {
            ...validAiResult,
            image_assessment: {
                ...validAiResult.image_assessment,
                relevant: false,
                uncertain: true
            },
            correction_issues: [{
                issue_type: "WRONG_PRODUCT_IMAGE",
                confidence: 0.99,
                instruction: "Please upload a clear image of the correct product."
            }]
        },
        {
            ...validAiResult,
            blocking_warnings: ["Suspicious product content"]
        },
        {
            ...validAiResult,
            correction_issues: [{
                issue_type: "MISSING_DESCRIPTION",
                confidence: 0.6,
                instruction: "Please add a short description."
            }],
            mandatory_checks: {
                ...validAiResult.mandatory_checks,
                description: false
            }
        }
    ]) {
        assert.equal(evaluateProductVerificationPolicy({
            aiResult,
            categoryId: 1,
            activeCategoryIds: [1, 2],
            duplicateRisk: false
        }).status, "NEEDS_ADMIN_REVIEW");
    }
});

test("malformed AI output is rejected by backend validation", () => {
    assert.throws(
        () => validateAiProductResult({
            overall_score: "high",
            mandatory_checks: {}
        }),
        /invalid|incomplete/i
    );
});

test("Groq timeouts are retryable and product leases exceed the configured timeout", () => {
    assert.equal(
        getProductVerificationErrorCode({
            name: "APIConnectionTimeoutError",
            message: "Request timed out."
        }),
        "GROQ_TIMEOUT"
    );
    assert.equal(
        getProductVerificationErrorCode({
            name: "AbortError",
            message: "Request aborted."
        }),
        "GROQ_TIMEOUT"
    );

    const originalGroqTimeout = process.env.GROQ_TIMEOUT_MS;
    const originalLeaseSeconds = process.env.AI_PRODUCT_JOB_LEASE_SECONDS;
    process.env.GROQ_TIMEOUT_MS = "120000";
    process.env.AI_PRODUCT_JOB_LEASE_SECONDS = "90";
    try {
        assert.ok(getProductVerificationLeaseSeconds() >= 160);
    } finally {
        if (originalGroqTimeout === undefined) delete process.env.GROQ_TIMEOUT_MS;
        else process.env.GROQ_TIMEOUT_MS = originalGroqTimeout;
        if (originalLeaseSeconds === undefined) {
            delete process.env.AI_PRODUCT_JOB_LEASE_SECONDS;
        } else {
            process.env.AI_PRODUCT_JOB_LEASE_SECONDS = originalLeaseSeconds;
        }
    }
});

test("product creation commits product, verification history, and queue atomically", async () => {
    const originalGetConnection = pool.getConnection;
    const statements = [];
    const revisionNumbers = [];
    const revisionHashes = [];
    let committed = false;
    let rolledBack = false;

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
        execute: async (sql, values = []) => {
            statements.push(sql);
            if (sql.includes("verification_revision_hash = ?")) {
                revisionNumbers.push(values[0]);
                revisionHashes.push(values[1]);
            }
            if (sql.includes("INSERT INTO products")) {
                return [{ affectedRows: 1, insertId: 31 }, []];
            }
            if (sql.includes("SELECT id, revision_number")) {
                return [[{ id: 41, revision_number: 1 }], []];
            }
            return [{ affectedRows: 1 }, []];
        }
    });

    try {
        const productId = await createProduct(7, {
            shop_id: 8,
            category_id: 9,
            product_name: "Basmati Rice",
            slug: "basmati-rice",
            description: "Rice",
            price: 120,
            discount_price: null,
            stock_quantity: 3,
            unit: "kg",
            product_image: "/uploads/products/00000000-0000-4000-8000-000000000001.jpg"
        });

        assert.equal(productId, 31);
        assert.equal(committed, true);
        assert.equal(rolledBack, false);
        assert.ok(statements.some((sql) => String(sql).includes("INSERT INTO product_verifications")));
        assert.ok(statements.some((sql) => String(sql).includes("INSERT INTO product_verification_history")));
        assert.ok(statements.some((sql) => String(sql).includes("INSERT INTO product_verification_jobs")));
        assert.ok(statements.some((sql) => String(sql).includes("INSERT INTO background_job_outbox")));
        assert.ok(statements.some((sql) =>
            String(sql).includes("verification_revision_hash = ?")
        ));
        assert.ok(
            statements.findIndex((sql) =>
                String(sql).includes("INSERT INTO background_job_outbox")
            ) < statements.indexOf("COMMIT")
        );
        assert.equal(revisionHashes.length, 1);
        assert.equal(revisionNumbers[0], 1);
        assert.equal(revisionHashes[0], createProductRevisionHash({
            product_name: "Basmati Rice",
            slug: "basmati-rice",
            description: "Rice",
            category_id: 9,
            price: 120,
            discount_price: null,
            unit: "kg",
            product_image: "/uploads/products/00000000-0000-4000-8000-000000000001.jpg"
        }));
    } finally {
        pool.getConnection = originalGetConnection;
    }
});

test("product creation rolls back if verification job creation fails", async () => {
    const originalGetConnection = pool.getConnection;
    let rolledBack = false;

    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {
            rolledBack = true;
        },
        release: () => {},
        execute: async (sql) => {
            if (sql.includes("INSERT INTO products")) {
                return [{ affectedRows: 1, insertId: 32 }, []];
            }
            if (sql.includes("SELECT id, revision_number")) {
                return [[{ id: 42, revision_number: 1 }], []];
            }
            if (sql.includes("INSERT INTO product_verification_jobs")) {
                throw new Error("queue insert failed");
            }
            return [{ affectedRows: 1 }, []];
        }
    });

    try {
        await assert.rejects(
            createProduct(7, {
                shop_id: 8,
                category_id: 9,
                product_name: "Basmati Rice",
                slug: "basmati-rice",
                description: "Rice",
                price: 120,
                discount_price: null,
                stock_quantity: 3,
                unit: "kg",
                product_image: null
            }),
            /queue insert failed/
        );
        assert.equal(rolledBack, true);
    } finally {
        pool.getConnection = originalGetConnection;
    }
});

test("product creation rolls back if its outbox event cannot be inserted", async () => {
    const originalGetConnection = pool.getConnection;
    let rolledBack = false;

    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {
            rolledBack = true;
        },
        release: () => {},
        execute: async (sql) => {
            if (sql.includes("INSERT INTO products")) {
                return [{ affectedRows: 1, insertId: 33 }, []];
            }
            if (sql.includes("SELECT id, revision_number")) {
                return [[{ id: 43, revision_number: 1 }], []];
            }
            if (sql.includes("INSERT INTO background_job_outbox")) {
                throw new Error("outbox insert failed");
            }
            return [{ affectedRows: 1 }, []];
        }
    });

    try {
        await assert.rejects(
            createProduct(7, {
                shop_id: 8,
                category_id: 9,
                product_name: "Basmati Rice",
                slug: "basmati-rice",
                description: "Rice",
                price: 120,
                discount_price: null,
                stock_quantity: 3,
                unit: "kg",
                product_image: null
            }),
            /outbox insert failed/
        );
        assert.equal(rolledBack, true);
    } finally {
        pool.getConnection = originalGetConnection;
    }
});

test("repeated identical submissions create new history revisions and reuse one job", async () => {
    let revisionNumber = 1;
    let jobUpdates = 0;
    let jobInserts = 0;
    const historyRevisions = [];
    const product = createRevisionProduct();

    const connection = {
        execute: async (sql, values = []) => {
            if (sql.includes("FROM product_verification_jobs")) {
                return [[{ id: 71 }], []];
            }
            if (sql.includes("FROM product_verifications")) {
                return [[{ id: 61, revision_number: revisionNumber }], []];
            }
            if (sql.includes("UPDATE product_verifications")) {
                revisionNumber = values[0];
                return [{ affectedRows: 1 }, []];
            }
            if (sql.includes("INSERT INTO product_verification_history")) {
                historyRevisions.push({
                    revision: values[2],
                    hash: values[3],
                    attempt: null
                });
                return [{ insertId: historyRevisions.length }, []];
            }
            if (sql.includes("UPDATE product_verification_jobs")) {
                jobUpdates += 1;
                return [{ affectedRows: 1 }, []];
            }
            if (sql.includes("INSERT INTO product_verification_jobs")) {
                jobInserts += 1;
                return [{ insertId: 71 }, []];
            }
            if (sql.includes("INSERT INTO background_job_outbox")) {
                return [{ insertId: 91 }, []];
            }
            throw new Error(`Unexpected SQL in test: ${sql}`);
        }
    };

    await resetProductVerificationForRevision(connection, 31, 8, 7, product);
    await resetProductVerificationForRevision(connection, 31, 8, 7, product);

    assert.deepEqual(historyRevisions.map((entry) => entry.revision), [2, 3]);
    assert.equal(historyRevisions[0].hash, historyRevisions[1].hash);
    assert.deepEqual(historyRevisions.map((entry) => entry.attempt), [null, null]);
    assert.equal(jobUpdates, 2);
    assert.equal(jobInserts, 0);
});

test("important product edit resets verification in the same transaction", async () => {
    const existing = createRevisionProduct();
    const calls = [];
    const revisionNumbers = [];
    const revisionHashes = [];
    const nextProduct = {
        product_name: "Basmati Rice",
        slug: "basmati-rice",
        description: "Updated rice description",
        category_id: 9,
        price: 120,
        discount_price: null,
        unit: "kg",
        product_image: existing.product_image
    };
    let committed = false;
    let rolledBack = false;

    await withPoolGetConnection(async () => ({
        beginTransaction: async () => calls.push("BEGIN"),
        commit: async () => {
            committed = true;
            calls.push("COMMIT");
        },
        rollback: async () => {
            rolledBack = true;
        },
        release: () => {},
        execute: async (sql, values = []) => {
            calls.push(sql);
            if (sql.includes("verification_revision_hash = ?")) {
                revisionNumbers.push(values[0]);
                revisionHashes.push(values[1]);
                return [{ affectedRows: 1 }, []];
            }
            if (sql.includes("SELECT p.*")) return [[existing], []];
            if (sql.includes("SELECT id") && sql.includes("FROM categories")) {
                return [[{ id: 9 }], []];
            }
            if (sql.includes("FROM product_verification_jobs")) {
                return [[{ id: 71 }], []];
            }
            if (sql.includes("FROM product_verifications")) {
                return [[{ id: 61, revision_number: 1 }], []];
            }
            if (sql.includes("INSERT INTO product_verification_history")) {
                assert.equal(values[2], 2);
                return [{ insertId: 2 }, []];
            }
            if (sql.includes("INSERT INTO background_job_outbox")) {
                return [{ insertId: 91 }, []];
            }
            return [{ affectedRows: 1 }, []];
        }
    }), async () => {
        await updateProduct(31, 7, {
            ...nextProduct,
            stock_quantity: 3
        });
    });

    assert.equal(committed, true);
    assert.equal(rolledBack, false);
    assert.ok(calls.some((sql) => String(sql).includes("UPDATE product_verifications")));
    assert.ok(calls.some((sql) => String(sql).includes("UPDATE product_verification_jobs")));
    assert.equal(revisionHashes.length, 1);
    assert.equal(revisionNumbers[0], 2);
    assert.equal(revisionHashes[0], createProductRevisionHash(nextProduct));
    assert.ok(calls.indexOf("BEGIN") < calls.findIndex((sql) =>
        String(sql).includes("UPDATE product_verification_jobs")
    ));
});

test("important edits cannot resubmit a product after its current revision was Admin rejected", async () => {
    const calls = [];
    const connection = {
        execute: async (sql) => {
            calls.push(sql);
            if (sql.includes("FROM product_verification_jobs")) return [[], []];
            if (sql.includes("FROM product_verifications")) {
                return [[{
                    id: 61,
                    revision_number: 4,
                    verification_status: "ADMIN_REJECTED"
                }], []];
            }
            throw new Error(`Unexpected SQL in rejected revision test: ${sql}`);
        }
    };

    await assert.rejects(
        resetProductVerificationForRevision(
            connection,
            31,
            8,
            7,
            createRevisionProduct({ description: "Changed after rejection" })
        ),
        { statusCode: 409 }
    );
    assert.ok(calls.every((sql) =>
        !/UPDATE product_verifications|INSERT INTO product_verification_history|UPDATE product_verification_jobs/i.test(sql)
    ));
});

test("stock-only update does not write verification state or jobs", async () => {
    const originalExecute = pool.execute;
    const statements = [];
    pool.execute = async (sql) => {
        statements.push(sql);
        return [{ affectedRows: 1 }, []];
    };

    try {
        await updateProductStock(31, 7, 12);
        assert.equal(statements.length, 1);
        assert.match(statements[0], /UPDATE products/);
        assert.doesNotMatch(statements[0], /product_verification/i);
    } finally {
        pool.execute = originalExecute;
    }
});

const createQueuePool = (state) => {
    let transactionHeld = false;
    const waiters = [];

    const acquire = async () => {
        if (transactionHeld) {
            await new Promise((resolve) => waiters.push(resolve));
        }
        transactionHeld = true;
    };
    const release = () => {
        transactionHeld = false;
        waiters.shift()?.();
    };

    return async () => ({
        beginTransaction: acquire,
        commit: async () => release(),
        rollback: async () => release(),
        release: () => {},
        execute: async (sql, values = []) => {
            if (
                sql.includes("SELECT *") &&
                sql.includes("job_status = 'processing'") &&
                sql.includes("lease_until <")
            ) {
                state.recoveryQuery = sql;
                return [state.expired ? [{ ...state.job }] : [], []];
            }
            if (sql.includes("job_status IN ('pending', 'retrying')")) {
                const eligible = ["pending", "retrying"].includes(state.job.job_status) &&
                    state.ready !== false &&
                    state.job.attempt_count < state.job.max_attempts;
                return [eligible ? [{ ...state.job }] : [], []];
            }
            if (sql.includes("SELECT id") && sql.includes("FROM product_verifications")) {
                return [[{ id: state.verification.id }], []];
            }
            if (sql.includes("MAX(attempt_number)")) {
                return [[{ next_attempt_number: state.historyCount + 1 }], []];
            }
            if (sql.includes("UPDATE product_verification_jobs") &&
                sql.includes("SET job_status = ?")) {
                state.job.job_status = values[0];
                state.job.last_error_code = values[2];
                state.job.last_error_message = values[3];
                state.job.lock_token = null;
                state.job.lease_until = null;
                state.expired = false;
                state.ready = false;
                return [{ affectedRows: 1 }, []];
            }
            if (sql.includes("UPDATE product_verification_jobs") &&
                sql.includes("SET job_status = 'processing'")) {
                state.job.job_status = "processing";
                state.job.attempt_count += 1;
                state.job.locked_by = values[0];
                state.job.lock_token = values[1];
                state.job.lease_until = values[2];
                return [{ affectedRows: 1 }, []];
            }
            if (sql.includes("UPDATE product_verifications")) {
                state.verification.verification_status =
                    sql.includes("'AI_PROCESSING'")
                        ? "AI_PROCESSING"
                        : values[0];
                state.verification.last_error_code = values[1] || null;
                return [{ affectedRows: 1 }, []];
            }
            if (sql.includes("INSERT INTO product_verification_history")) {
                state.historyCount += 1;
                return [{ insertId: state.historyCount }, []];
            }
            throw new Error(`Unexpected queue SQL in test: ${sql}`);
        }
    });
};

const createQueueState = (overrides = {}) => ({
    recoveryQuery: null,
    job: {
        id: 81,
        product_id: 31,
        verification_id: 61,
        revision_number: 1,
        revision_hash: "a".repeat(64),
        job_status: "pending",
        attempt_count: 0,
        max_attempts: 3,
        lock_token: null,
        ...overrides.job
    },
    verification: {
        id: 61,
        revision_number: 1,
        revision_hash: "a".repeat(64),
        verification_status: "PENDING_AI",
        ...overrides.verification
    },
    ready: overrides.ready !== false,
    expired: Boolean(overrides.expired),
    historyCount: 0
});

test("two workers claim a pending job only once", async () => {
    const state = createQueueState();
    await withPoolGetConnection(
        createQueuePool(state),
        async () => {
            const claims = await Promise.all([
                claimNextProductVerificationJob(),
                claimNextProductVerificationJob()
            ]);
            assert.equal(claims.filter(Boolean).length, 1);
            assert.equal(state.job.job_status, "processing");
            assert.equal(state.job.attempt_count, 1);
            assert.equal(typeof state.job.lock_token, "string");
            assert.equal(state.verification.verification_status, "AI_PROCESSING");
        }
    );
});

test("expired queue leases retry below the limit and fail terminally at the limit", async () => {
    const retryState = createQueueState({
        job: {
            job_status: "processing",
            attempt_count: 1,
            lock_token: "expired-token"
        },
        verification: { verification_status: "AI_PROCESSING" },
        expired: true
    });

    await withPoolGetConnection(createQueuePool(retryState), async () => {
        assert.equal(await claimNextProductVerificationJob(), null);
        assert.equal(retryState.job.job_status, "retrying");
        assert.equal(retryState.verification.verification_status, "PENDING_AI");
        assert.equal(retryState.historyCount, 1);
        assert.match(retryState.recoveryQuery, /LIMIT 25\s+FOR UPDATE/);
    });

    const terminalState = createQueueState({
        job: {
            job_status: "processing",
            attempt_count: 3,
            max_attempts: 3,
            lock_token: "expired-token"
        },
        verification: { verification_status: "AI_PROCESSING" },
        expired: true
    });

    await withPoolGetConnection(createQueuePool(terminalState), async () => {
        assert.equal(await claimNextProductVerificationJob(), null);
        assert.equal(terminalState.job.job_status, "failed");
        assert.equal(terminalState.verification.verification_status, "AI_FAILED");
        assert.equal(terminalState.historyCount, 1);
        assert.notEqual(terminalState.verification.verification_status, "ADMIN_REJECTED");
    });
});

const withCompletionPool = async ({
    job,
    verification,
    product,
    previousHistoryAttempts = 0,
    action
}) => {
    const statements = [];
    let historyAttemptNumber = previousHistoryAttempts;
    const connection = {
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: async (sql, values = []) => {
            statements.push({ sql, values });
            if (sql.includes("FROM product_verification_jobs")) {
                return [[{ ...job }], []];
            }
            if (sql.includes("FROM product_verifications")) {
                return [[{ ...verification }], []];
            }
            if (sql.includes("FROM products p")) {
                return [product ? [{ ...product }] : [], []];
            }
            if (sql.includes("MAX(attempt_number)")) {
                return [[{
                    next_attempt_number: historyAttemptNumber + 1
                }], []];
            }
            if (sql.includes("UPDATE product_verifications")) {
                verification.verification_status = sql.includes("'AI_FAILED'")
                    ? "AI_FAILED"
                    : sql.includes("'PENDING_AI'")
                        ? "PENDING_AI"
                        : values[0];
                return [{ affectedRows: 1 }, []];
            }
            if (sql.includes("UPDATE product_verification_jobs")) {
                job.job_status = sql.includes("'completed'")
                    ? "completed"
                    : sql.includes("'retrying'")
                        ? "retrying"
                        : sql.includes("'failed'")
                            ? "failed"
                            : values[0];
                return [{ affectedRows: 1 }, []];
            }
            if (sql.includes("INSERT INTO product_verification_history")) {
                historyAttemptNumber = values[5];
                return [{ insertId: 1 }, []];
            }
            throw new Error(`Unexpected completion SQL in test: ${sql}`);
        }
    };

    return withPoolGetConnection(async () => connection, async () => ({
        result: await action(statements),
        statements
    }));
};

test("auto-approved ordinary warnings and uncertainties remain in verification history", async () => {
    const product = createRevisionProduct();
    const revisionHash = createProductRevisionHash(product);
    const aiResult = validateAiProductResult({
        ...validAiResult,
        overall_score: 0.90,
        recommendation: "NEEDS_REVIEW",
        warnings: ["Category spelling typo", "Currency not specified."],
        uncertainties: ["Category spelling typo", "Currency not specified."],
        blocking_warnings: [],
        blocking_uncertainties: []
    });
    const decision = evaluateProductVerificationPolicy({
        aiResult,
        categoryId: product.category_id,
        activeCategoryIds: [product.category_id],
        duplicateRisk: false
    });
    const state = createQueueState({
        job: {
            job_status: "processing",
            attempt_count: 1,
            lock_token: "apple-approval-token",
            revision_hash: revisionHash
        },
        verification: {
            revision_hash: revisionHash,
            verification_status: "AI_PROCESSING"
        }
    });
    const { statements } = await withCompletionPool({
        job: state.job,
        verification: state.verification,
        product,
        action: async () => completeProductVerificationJob(state.job, {
            type: "success",
            status: decision.status,
            score: aiResult.overall_score,
            model: "test-model",
            mandatoryChecksPassed: decision.mandatoryChecksPassed,
            decisionReason: decision.reason,
            result: aiResult,
            snapshot: product
        })
    });

    assert.equal(decision.status, "AUTO_APPROVED");
    const verificationUpdate = statements.find((entry) =>
        entry.sql.includes("UPDATE product_verifications")
    );
    const historyInsert = statements.find((entry) =>
        entry.sql.includes("'AI_ATTEMPT'")
    );
    assert.deepEqual(JSON.parse(verificationUpdate.values[5]).uncertainties, [
        "Category spelling typo",
        "Currency not specified."
    ]);
    assert.deepEqual(JSON.parse(verificationUpdate.values[7]), aiResult.warnings);
    assert.deepEqual(JSON.parse(historyInsert.values[11]), aiResult.warnings);
    assert.ok(JSON.parse(historyInsert.values[10]).some((reason) =>
        reason.includes("Automatic approval:")
    ));
});

test("AI correction decision and owner-safe instructions persist with the current history attempt", async () => {
    const product = createRevisionProduct();
    const revisionHash = createProductRevisionHash(product);
    const aiResult = validateAiProductResult({
        ...validAiResult,
        mandatory_checks: {
            ...validAiResult.mandatory_checks,
            image: false
        },
        image_assessment: {
            ...validAiResult.image_assessment,
            relevant: false
        },
        correction_issues: [{
            issue_type: "WRONG_PRODUCT_IMAGE",
            confidence: 0.96,
            instruction: "Your uploaded image does not match this product. Please upload a clear image of the correct product."
        }]
    });
    const decision = evaluateProductVerificationPolicy({
        aiResult,
        categoryId: product.category_id,
        activeCategoryIds: [product.category_id],
        duplicateRisk: false
    });
    const state = createQueueState({
        job: {
            job_status: "processing",
            attempt_count: 1,
            lock_token: "correction-token",
            revision_hash: revisionHash
        },
        verification: {
            revision_hash: revisionHash,
            verification_status: "AI_PROCESSING"
        }
    });
    const { statements } = await withCompletionPool({
        job: state.job,
        verification: state.verification,
        product,
        action: async () => completeProductVerificationJob(state.job, {
            type: "success",
            status: decision.status,
            score: aiResult.overall_score,
            model: "test-model",
            mandatoryChecksPassed: decision.mandatoryChecksPassed,
            decisionReason: decision.reason,
            corrections: decision.corrections,
            result: aiResult,
            snapshot: product
        })
    });

    assert.equal(decision.status, "CORRECTION_REQUESTED");
    const verificationUpdate = statements.find((entry) =>
        entry.sql.includes("UPDATE product_verifications")
    );
    const historyInsert = statements.find((entry) =>
        entry.sql.includes("'AI_ATTEMPT'")
    );
    const savedSuggestions = JSON.parse(verificationUpdate.values[8]);
    const historySuggestions = JSON.parse(historyInsert.values[12]);
    assert.equal(verificationUpdate.values[0], "CORRECTION_REQUESTED");
    assert.deepEqual(savedSuggestions.correction_instructions, decision.corrections);
    assert.deepEqual(historySuggestions.correction_instructions, decision.corrections);
    assert.equal(JSON.parse(historyInsert.values[9]).correction_issues[0].confidence, 0.96);
    assert.ok(JSON.parse(historyInsert.values[10]).some((reason) =>
        reason.includes("Correction requested:")
    ));
});

test("lock token prevents a stale worker from completing a claimed job", async () => {
    const state = createQueueState({
        job: {
            job_status: "processing",
            lock_token: "new-token"
        }
    });
    const { result, statements } = await withCompletionPool({
        job: state.job,
        verification: state.verification,
        product: createRevisionProduct(),
        action: async (queries) => completeProductVerificationJob(
            { ...state.job, lock_token: "old-token" },
            { type: "success", status: "AUTO_APPROVED" }
        ).then((value) => {
            queries.push({ sql: `result:${value}`, values: [] });
            return value;
        })
    });

    assert.equal(result, false);
    assert.equal(
        statements.some((entry) => entry.sql.includes("UPDATE product_verifications")),
        false
    );
});

test("stale revision result cannot approve a product edited during AI processing", async () => {
    const updatedProduct = createRevisionProduct({
        description: "Edited while verification was running"
    });
    const updatedHash = createProductRevisionHash(updatedProduct);
    const state = createQueueState({
        job: {
            job_status: "processing",
            lock_token: "valid-token"
        },
        verification: {
            revision_number: 2,
            revision_hash: updatedHash,
            verification_status: "PENDING_AI"
        }
    });
    state.job.revision_number = 1;

    const { result, statements } = await withCompletionPool({
        job: state.job,
        verification: state.verification,
        product: updatedProduct,
        action: async () => completeProductVerificationJob(
            state.job,
            {
                type: "success",
                status: "AUTO_APPROVED",
                score: 0.99,
                model: "test-model",
                mandatoryChecksPassed: true,
                result: validAiResult,
                snapshot: createRevisionProduct()
            }
        )
    });

    assert.equal(result, false);
    assert.equal(state.verification.verification_status, "PENDING_AI");
    assert.ok(statements.some((entry) =>
        entry.sql.includes("STALE_RESULT")
    ));
    assert.equal(
        statements.some((entry) => entry.sql.includes("SET verification_status = ?")),
        false
    );
});

test("temporary API errors retry using Retry-After and terminal failures become AI_FAILED", async () => {
    const product = createRevisionProduct();
    const revisionHash = createProductRevisionHash(product);
    const retryState = createQueueState({
        job: {
            job_status: "processing",
            attempt_count: 1,
            lock_token: "retry-token",
            revision_hash: revisionHash
        },
        verification: {
            revision_hash: revisionHash,
            verification_status: "AI_PROCESSING"
        }
    });

    const retryResult = await withCompletionPool({
        job: retryState.job,
        verification: retryState.verification,
        product,
        action: async () => completeProductVerificationJob(retryState.job, {
            type: "failure",
            temporary: true,
            errorCode: "GROQ_RATE_LIMIT",
            errorMessage: "Rate limited",
            retryAfterSeconds: 37,
            snapshot: product
        })
    });

    assert.equal(retryResult.result, true);
    assert.equal(retryState.job.job_status, "retrying");
    assert.equal(retryState.verification.verification_status, "PENDING_AI");
    assert.ok(retryResult.statements.some((entry) =>
        entry.sql.includes("DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? SECOND)") &&
        entry.values[0] === 37
    ));

    const terminalState = createQueueState({
        job: {
            job_status: "processing",
            attempt_count: 3,
            max_attempts: 3,
            lock_token: "terminal-token",
            revision_hash: revisionHash
        },
        verification: {
            revision_hash: revisionHash,
            verification_status: "AI_PROCESSING"
        }
    });
    const terminalResult = await withCompletionPool({
        job: terminalState.job,
        verification: terminalState.verification,
        product,
        action: async () => completeProductVerificationJob(terminalState.job, {
            type: "failure",
            temporary: true,
            errorCode: "GROQ_TIMEOUT",
            errorMessage: "Request timed out",
            snapshot: product
        })
    });

    assert.equal(terminalResult.result, true);
    assert.equal(terminalState.job.job_status, "failed");
    assert.equal(terminalState.verification.verification_status, "AI_FAILED");
    assert.notEqual(terminalState.verification.verification_status, "ADMIN_REJECTED");
});

test("Admin retries continue a unique history attempt sequence after resetting queue attempts", async () => {
    const product = createRevisionProduct();
    const revisionHash = createProductRevisionHash(product);
    const retriedJob = createQueueState({
        job: {
            job_status: "processing",
            attempt_count: 1,
            max_attempts: 5,
            lock_token: "admin-retry-token",
            revision_hash: revisionHash
        },
        verification: {
            revision_hash: revisionHash,
            verification_status: "AI_PROCESSING"
        }
    });

    const result = await withCompletionPool({
        job: retriedJob.job,
        verification: retriedJob.verification,
        product,
        previousHistoryAttempts: 5,
        action: async (statements) => completeProductVerificationJob(
            retriedJob.job,
            {
                type: "success",
                status: "NEEDS_ADMIN_REVIEW",
                score: 0.7,
                model: "test-model",
                mandatoryChecksPassed: false,
                decisionReason: "Admin review required: AI score is below threshold.",
                result: validAiResult,
                snapshot: product
            }
        ).then((value) => {
            assert.equal(value, true);
            return statements;
        })
    });

    const attemptInsert = result.result.find((entry) =>
        entry.sql.includes("'AI_ATTEMPT'")
    );
    assert.ok(attemptInsert);
    assert.equal(attemptInsert.values[5], 6);
    assert.ok(JSON.parse(attemptInsert.values[10]).some((reason) =>
        reason.includes("Admin review required: AI score is below threshold.")
    ));
});

