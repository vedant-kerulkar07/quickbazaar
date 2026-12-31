import assert from "node:assert/strict";
import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import test from "node:test";

import pool from "../src/config/database.js";
import adminRoutes from "../src/routes/adminRoutes.js";
import {
    approveAdminProductVerificationService,
    getAdminProductVerificationDetailsService,
    getAdminProductVerificationQueueService,
    rejectAdminProductVerificationService,
    requestAdminProductCorrectionService,
    retryAdminProductVerificationService
} from "../src/services/adminService.js";

const currentRevisionHash = "a".repeat(64);

const createProduct = (overrides = {}) => ({
    id: 21,
    shop_id: 8,
    category_id: 3,
    product_name: "Basmati Rice",
    slug: "basmati-rice",
    description: "Premium rice",
    price: "120.00",
    discount_price: null,
    unit: "kg",
    product_image: "/uploads/products/rice.jpg",
    verification_revision_number: 4,
    verification_revision_hash: currentRevisionHash,
    ...overrides
});

const createVerification = (overrides = {}) => ({
    id: 34,
    product_id: 21,
    verification_status: "NEEDS_ADMIN_REVIEW",
    revision_number: 4,
    revision_hash: currentRevisionHash,
    ai_score: "0.9200",
    model_name: "vision-model",
    attempt_count: 1,
    mandatory_checks_passed: 1,
    ai_result_json: { recommendation: "NEEDS_REVIEW", reasons: ["Image uncertain."] },
    reasons_json: ["Image uncertain."],
    warnings_json: [],
    suggestions_json: { name: "Basmati rice" },
    admin_decision: null,
    admin_id: null,
    admin_note: null,
    decided_at: null,
    last_error_code: null,
    last_error_message: null,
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

const createVerificationConnection = ({
    product = createProduct(),
    verification = createVerification(),
    job = null,
    shared = null
} = {}) => {
    const statements = [];
    const state = shared || {
        product,
        verification,
        job,
        history: []
    };

    return {
        state,
        statements,
        connection: {
            beginTransaction: async () => {},
            commit: async () => {},
            rollback: async () => {},
            release: () => {},
            execute: async (sql, values = []) => {
                statements.push({ sql, values });
                if (sql.includes("FROM products p") && sql.includes("FOR UPDATE")) {
                    return [state.product ? [{ ...state.product }] : [], []];
                }
                if (sql.includes("FROM product_verification_jobs") && sql.includes("FOR UPDATE")) {
                    return [state.job ? [{ ...state.job }] : [], []];
                }
                if (sql.includes("FROM product_verifications") && sql.includes("FOR UPDATE")) {
                    return [state.verification ? [{ ...state.verification }] : [], []];
                }
                if (sql.includes("UPDATE product_verification_jobs")) {
                    state.job = {
                        ...state.job,
                        job_status: "pending",
                        attempt_count: 0,
                        revision_number: values[1],
                        revision_hash: values[2]
                    };
                    return [{ affectedRows: 1 }, []];
                }
                if (sql.includes("INSERT INTO product_verification_jobs")) {
                    state.job = {
                        id: 55,
                        product_id: values[0],
                        verification_id: values[1],
                        revision_number: values[2],
                        revision_hash: values[3],
                        job_status: "pending",
                        attempt_count: 0
                    };
                    return [{ insertId: 55, affectedRows: 1 }, []];
                }
                if (sql.includes("UPDATE product_verifications")) {
                    if (sql.includes("verification_status = 'NEEDS_ADMIN_REVIEW'")) {
                        if (state.verification.verification_status !== "NEEDS_ADMIN_REVIEW") {
                            return [{ affectedRows: 0 }, []];
                        }
                        state.verification.verification_status = values[0];
                        state.verification.admin_decision = values[1];
                        state.verification.admin_id = values[2];
                        state.verification.admin_note = values[3];
                    } else {
                        if (state.verification.verification_status !== "AI_FAILED") {
                            return [{ affectedRows: 0 }, []];
                        }
                        state.verification.verification_status = "PENDING_AI";
                        state.verification.attempt_count = 0;
                        state.verification.ai_result_json = null;
                        state.verification.reasons_json = null;
                    }
                    return [{ affectedRows: 1 }, []];
                }
                if (sql.includes("INSERT INTO product_verification_history")) {
                    state.history.push({ sql, values });
                    return [{ insertId: state.history.length, affectedRows: 1 }, []];
                }
                if (sql.includes("INSERT INTO background_job_outbox")) {
                    return [{ insertId: 1, affectedRows: 1 }, []];
                }
                throw new Error(`Unexpected SQL in verification test: ${sql}`);
            }
        }
    };
};

test("Admin queue validation and status-based SQL filters are strict", async () => {
    const queries = [];
    await withPoolExecute(async (sql, values) => {
        queries.push({ sql, values });
        if (sql.includes("COUNT(*)")) return [[{ total: 0 }], []];
        return [[], []];
    }, async () => {
        const review = await getAdminProductVerificationQueueService({
            queue: "review",
            search: "Rice",
            page: "2",
            limit: "15"
        });
        assert.equal(review.queue, "review");
        assert.equal(review.pagination.page, 2);
        assert.match(queries[0].sql, /pv\.verification_status = 'NEEDS_ADMIN_REVIEW'/);
        assert.deepEqual(queries[0].values, ["%Rice%", "%Rice%", "%Rice%", "%Rice%", "%Rice%"]);

        queries.length = 0;
        await getAdminProductVerificationQueueService({ queue: "failed" });
        assert.match(queries[0].sql, /pv\.verification_status = 'AI_FAILED'/);

        queries.length = 0;
        await getAdminProductVerificationQueueService({
            queue: "history",
            status: "ADMIN_REJECTED"
        });
        assert.match(queries[0].sql, /pv\.verification_status IN/);
        assert.ok(queries[0].sql.includes("pv.verification_status = ?"));
        assert.deepEqual(queries[0].values, ["ADMIN_REJECTED"]);
    });

    await assert.rejects(
        getAdminProductVerificationQueueService({ queue: "history", status: "AI_FAILED" }),
        { statusCode: 400 }
    );
    await assert.rejects(
        getAdminProductVerificationQueueService({ queue: "review", page: 0 }),
        { statusCode: 400 }
    );
});

test("Admin details return full JSON history without exposing raw server error messages", async () => {
    await withPoolExecute(async (sql) => {
        if (sql.includes("FROM product_verifications pv")) {
            return [[{
                product_id: 21,
                verification_id: 34,
                verification_status: "NEEDS_ADMIN_REVIEW",
                revision_number: 4,
                revision_hash: currentRevisionHash,
                is_current_revision: 1,
                ai_result_json: JSON.stringify({ reasons: ["Uncertain image."] }),
                reasons_json: JSON.stringify(["Uncertain image."]),
                warnings_json: "[]",
                suggestions_json: JSON.stringify({ name: "Rice" })
            }], []];
        }
        if (sql.includes("FROM product_verification_history")) {
            assert.doesNotMatch(sql, /error_message/);
            return [[{
                id: 1,
                revision_number: 4,
                revision_hash: currentRevisionHash,
                event_type: "SUBMITTED",
                event_status: "PENDING_AI",
                attempt_number: null,
                original_snapshot_json: JSON.stringify({ product_name: "Basmati Rice" }),
                ai_result_json: null,
                reasons_json: null,
                warnings_json: null,
                suggestions_json: null,
                error_code: null,
                created_at: "2026-01-01T00:00:00.000Z"
            }], []];
        }
        throw new Error(`Unexpected query: ${sql}`);
    }, async () => {
        const details = await getAdminProductVerificationDetailsService(21);
        assert.equal(details.ai_result_json.reasons[0], "Uncertain image.");
        assert.equal(details.history.length, 1);
        assert.equal(details.history[0].original_snapshot_json.product_name, "Basmati Rice");
        assert.equal("last_error_message" in details, false);
        assert.equal("error_message" in details.history[0], false);
    });
});

test("Admin approve records the authenticated Admin and preserves AI assessment history", async () => {
    const mock = createVerificationConnection();
    await withPoolConnection(async () => mock.connection, async () => {
        const result = await approveAdminProductVerificationService(21, 7, "Reviewed image.");
        assert.equal(result.verification_status, "ADMIN_APPROVED");
        assert.equal(mock.state.verification.admin_id, 7);
        assert.equal(mock.state.verification.admin_note, "Reviewed image.");
        assert.deepEqual(mock.state.verification.ai_result_json, {
            recommendation: "NEEDS_REVIEW",
            reasons: ["Image uncertain."]
        });
        assert.equal(mock.state.history.length, 1);
        assert.equal(mock.state.history[0].values[14], "ADMIN_APPROVED");
        assert.equal(mock.state.history[0].values[13], 7);
        assert.ok(mock.state.history[0].values[9].includes("Image uncertain."));
        assert.ok(mock.statements.every(({ sql }) => !sql.includes("UPDATE products")));
    });
});

test("Admin rejection and correction require a nonempty reason or instruction", async () => {
    await assert.rejects(rejectAdminProductVerificationService(21, 7, "  "), {
        statusCode: 400
    });
    await assert.rejects(requestAdminProductCorrectionService(21, 7, ""), {
        statusCode: 400
    });

    const rejected = createVerificationConnection();
    await withPoolConnection(async () => rejected.connection, async () => {
        const result = await rejectAdminProductVerificationService(21, 7, "Image does not match.");
        assert.equal(result.verification_status, "ADMIN_REJECTED");
        assert.equal(rejected.state.verification.admin_note, "Image does not match.");
    });

    const correction = createVerificationConnection();
    await withPoolConnection(async () => correction.connection, async () => {
        const result = await requestAdminProductCorrectionService(21, 7, "Add a clear unit size.");
        assert.equal(result.verification_status, "CORRECTION_REQUESTED");
        assert.equal(correction.state.verification.admin_note, "Add a clear unit size.");
    });
});

test("Admin decisions reject stale revisions and duplicate concurrent decisions", async () => {
    const stale = createVerificationConnection({
        product: createProduct({ verification_revision_number: 5 })
    });
    await withPoolConnection(async () => stale.connection, async () => {
        await assert.rejects(approveAdminProductVerificationService(21, 7, null), {
            statusCode: 409
        });
        assert.equal(stale.state.history.length, 0);
    });

    const shared = {
        product: createProduct(),
        verification: createVerification(),
        job: null,
        history: []
    };
    let tail = Promise.resolve();
    const getConnection = async () => {
        let releaseTransaction;
        return {
            beginTransaction: async () => {
                const previous = tail;
                tail = new Promise((resolve) => { releaseTransaction = resolve; });
                await previous;
            },
            commit: async () => releaseTransaction(),
            rollback: async () => releaseTransaction(),
            release: () => {},
            execute: async (sql, values = []) => {
                const mock = createVerificationConnection({ shared });
                return mock.connection.execute(sql, values);
            }
        };
    };
    await withPoolConnection(getConnection, async () => {
        const results = await Promise.allSettled([
            approveAdminProductVerificationService(21, 7, null),
            rejectAdminProductVerificationService(21, 8, "Not suitable.")
        ]);
        assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
        assert.equal(results.filter((result) => result.status === "rejected").length, 1);
        assert.equal(shared.history.length, 1);
    });
});

test("Admin retry only requeues a current terminal failure and records the old AI result", async () => {
    const mock = createVerificationConnection({
        verification: createVerification({
            verification_status: "AI_FAILED",
            last_error_code: "GROQ_TIMEOUT"
        }),
        job: {
            id: 55,
            product_id: 21,
            verification_id: 34,
            revision_number: 4,
            revision_hash: currentRevisionHash,
            job_status: "failed",
            attempt_count: 5
        }
    });
    await withPoolExecute(async () => [[], []], async () => {
        await withPoolConnection(async () => mock.connection, async () => {
            const result = await retryAdminProductVerificationService(
                21,
                7,
                "Retry after service recovery."
            );
            assert.equal(result.verification_status, "PENDING_AI");
            assert.equal(mock.state.job.job_status, "pending");
            assert.equal(mock.state.verification.attempt_count, 0);
            assert.equal(mock.state.history.length, 1);
            assert.equal(mock.state.history[0].values[14], "RETRY");
            assert.ok(mock.state.history[0].values[9].includes("Image uncertain."));
            assert.equal(mock.state.history[0].values[15], "Retry after service recovery.");
        });
    });
    await withPoolConnection(async () => mock.connection, async () => {
        await assert.rejects(retryAdminProductVerificationService(21, 7, null), {
            statusCode: 409
        });
    });
});

test("Admin retry blocks an active job and a job for an outdated revision", async () => {
    const active = createVerificationConnection({
        verification: createVerification({ verification_status: "AI_FAILED" }),
        job: {
            id: 55,
            job_status: "processing",
            revision_number: 4,
            revision_hash: currentRevisionHash
        }
    });
    await withPoolConnection(async () => active.connection, async () => {
        await assert.rejects(retryAdminProductVerificationService(21, 7, null), {
            statusCode: 409
        });
        assert.equal(active.state.history.length, 0);
    });

    const staleJob = createVerificationConnection({
        verification: createVerification({ verification_status: "AI_FAILED" }),
        job: {
            id: 55,
            job_status: "failed",
            revision_number: 3,
            revision_hash: "b".repeat(64)
        }
    });
    await withPoolConnection(async () => staleJob.connection, async () => {
        await assert.rejects(retryAdminProductVerificationService(21, 7, null), {
            statusCode: 409
        });
        assert.equal(staleJob.state.history.length, 0);
    });
});

test("Admin endpoints enforce authentication and Admin role and ignore body-supplied Admin IDs", async (t) => {
    const originalSecret = process.env.JWT_SECRET;
    const originalExecute = pool.execute;
    const originalGetConnection = pool.getConnection;
    process.env.JWT_SECRET = "admin-verification-test-secret";
    let updatedAdminId = null;
    const routeMock = createVerificationConnection();
    pool.execute = async (sql, values = []) => {
        if (sql.includes("FROM users") && sql.includes("WHERE id = ?")) {
            const userId = Number(values[0]);
            const rolesById = { 7: "admin", 11: "customer", 12: "shop_owner" };
            return [[{
                id: userId,
                role: rolesById[userId],
                status: "active",
                email_verified: 1
            }], []];
        }
        if (sql.includes("COUNT(*) AS total")) return [[{ total: 0 }], []];
        if (sql.includes("p.id AS product_id")) return [[], []];
        throw new Error(`Unexpected route test query: ${sql}`);
    };
    pool.getConnection = async () => {
        const connection = routeMock.connection;
        const originalExecute = connection.execute;
        connection.execute = async (sql, values = []) => {
            if (sql.includes("UPDATE product_verifications")) {
                updatedAdminId = values[2];
            }
            return originalExecute(sql, values);
        };
        return connection;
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

    const url = `http://127.0.0.1:${server.address().port}/api/admin/product-verifications`;
    const unauthenticated = await fetch(url);
    assert.equal(unauthenticated.status, 401);

    for (const [userId, role] of [[11, "customer"], [12, "shop_owner"]]) {
        const token = jwt.sign({ user_id: userId, role }, process.env.JWT_SECRET);
        const response = await fetch(url, {
            headers: { Cookie: `qb_token=${token}` }
        });
        assert.equal(response.status, 403);
    }

    const adminToken = jwt.sign({ user_id: 7, role: "admin" }, process.env.JWT_SECRET);
    const listResponse = await fetch(url, {
        headers: { Cookie: `qb_token=${adminToken}` }
    });
    assert.equal(listResponse.status, 200);

    const decisionResponse = await fetch(`${url}/21/approve`, {
        method: "POST",
        headers: {
            Cookie: `qb_token=${adminToken}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ adminId: 999, note: "Reviewed." })
    });
    assert.equal(decisionResponse.status, 200);
    assert.equal(updatedAdminId, 7);
});
