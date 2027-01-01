import assert from "node:assert/strict";
import test from "node:test";
import pool from "../src/config/database.js";
import {
    processOutboxEvent,
    publishOutboxEvent
} from "../src/services/backgroundJobOutboxService.js";
import {
    updateOwnerOrderStatus
} from "../src/models/ownerOrderModel.js";

const withPoolState = async (state, action, executePool = async () => [{ affectedRows: 1 }, []]) => {
    const originalGetConnection = pool.getConnection;
    const originalExecute = pool.execute;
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

    pool.getConnection = async () => ({
        beginTransaction: acquire,
        commit: async () => release(),
        rollback: async () => release(),
        release: () => {},
        execute: async (sql, values = []) => {
            if (
                sql.includes("SELECT *") &&
                sql.includes("FROM background_job_outbox")
            ) {
                return [[{
                    ...state,
                    wait_seconds: state.waitSeconds ?? 0,
                    lease_wait_seconds: state.leaseWaitSeconds ?? 0
                }], []];
            }
            if (sql.includes("SET event_status = 'publishing'")) {
                assert.match(sql, /INTERVAL 360 SECOND/);
                state.event_status = "publishing";
                state.publish_attempt_count += 1;
                state.lock_token = values[0];
                return [{ affectedRows: 1 }, []];
            }
            if (sql.includes("SET event_status = 'processing'")) {
                assert.match(sql, /INTERVAL 360 SECOND/);
                state.event_status = "processing";
                state.attempt_count += 1;
                state.lock_token = values[0];
                state.leaseWaitSeconds = 360;
                return [{ affectedRows: 1 }, []];
            }
            throw new Error(`Unexpected outbox connection query: ${sql}`);
        }
    });

    pool.execute = async (sql, values = []) => {
        if (sql.includes("UPDATE background_job_outbox")) {
            const eventId = values.find((value) => value === state.event_id);
            if (sql.includes("SET event_status = 'published'")) {
                state.event_status = "published";
            } else if (sql.includes("SET event_status = 'completed'")) {
                state.event_status = "completed";
            } else if (sql.includes("SET event_status = 'failed'")) {
                state.event_status = "failed";
                state.next_attempt_delay = values[0];
                state.last_error_code = values[1];
                state.last_error_message = values[2];
            } else if (sql.includes("SET event_status = 'retrying'")) {
                state.event_status = "retrying";
                state.next_attempt_delay = values[0];
                state.last_error_code = values[1];
                state.last_error_message = values[2];
            }
            return [{ affectedRows: eventId === undefined ? 1 : 1 }, []];
        }
        return executePool(sql, values, state);
    };

    try {
        return await action();
    } finally {
        pool.getConnection = originalGetConnection;
        pool.execute = originalExecute;
    }
};

const createEvent = (overrides = {}) => ({
    id: 91,
    event_id: "8a89109d-14d1-4eb6-84d4-8e92d09c4d18",
    event_type: "delivery_assignment",
    aggregate_id: 24,
    aggregate_version: null,
    event_status: "published",
    attempt_count: 0,
    publish_attempt_count: 0,
    lock_token: null,
    ...overrides
});

test("QStash publication failure leaves a retryable outbox event", async () => {
    const state = createEvent({ event_status: "pending" });
    const originalBackendUrl = process.env.BACKEND_PUBLIC_URL;
    process.env.BACKEND_PUBLIC_URL = "https://api.quickbazaar.example";

    try {
        await withPoolState(state, async () => {
            const result = await publishOutboxEvent(state.event_id, {
                publishJSON: async () => {
                    throw new Error("QStash unavailable");
                }
            });

            assert.deepEqual(result, {
                published: false,
                reason: "publish_failed"
            });
            assert.equal(state.event_status, "retrying");
            assert.equal(state.last_error_code, "QSTASH_PUBLISH_FAILED");
            assert.ok(state.next_attempt_delay >= 1);
        });
    } finally {
        if (originalBackendUrl === undefined) delete process.env.BACKEND_PUBLIC_URL;
        else process.env.BACKEND_PUBLIC_URL = originalBackendUrl;
    }
});

test("published events use the configured endpoint and a per-attempt QStash deduplication ID", async () => {
    const state = createEvent({ event_status: "pending" });
    const originalBackendUrl = process.env.BACKEND_PUBLIC_URL;
    process.env.BACKEND_PUBLIC_URL = "https://api.quickbazaar.example";
    let publishedRequest;

    try {
        await withPoolState(state, async () => {
            const result = await publishOutboxEvent(state.event_id, {
                publishJSON: async (request) => {
                    publishedRequest = request;
                    return { messageId: "qstash-message-1" };
                }
            });

            assert.equal(result.published, true);
            assert.equal(state.event_status, "published");
        });
    } finally {
        if (originalBackendUrl === undefined) delete process.env.BACKEND_PUBLIC_URL;
        else process.env.BACKEND_PUBLIC_URL = originalBackendUrl;
    }

    assert.equal(
        publishedRequest.url,
        "https://api.quickbazaar.example/api/internal/qstash/events"
    );
    assert.deepEqual(publishedRequest.body, { eventId: state.event_id });
    assert.equal(publishedRequest.retries, 3);
    assert.equal(
        publishedRequest.deduplicationId,
        `qb-${state.event_id.replaceAll("-", "")}-1`
    );
});

test("duplicate QStash messages do not repeat a completed delivery operation", async () => {
    const state = createEvent({ event_status: "completed" });

    await withPoolState(state, async () => {
        let assignments = 0;
        const result = await processOutboxEvent(state.event_id, {
            assignDelivery: async () => {
                assignments += 1;
                return { delivery_boy_id: 5 };
            }
        });

        assert.deepEqual(result, { state: "duplicate" });
        assert.equal(assignments, 0);
    });
});

test("concurrent outbox consumers serialize and only one claims the event", async () => {
    const state = createEvent();

    await withPoolState(state, async () => {
        const { claimOutboxEventForProcessing } =
            await import("../src/models/backgroundJobOutboxModel.js");
        const first = await claimOutboxEventForProcessing(state.event_id);
        const second = await claimOutboxEventForProcessing(state.event_id);

        assert.equal(first.state, "claimed");
        assert.equal(second.state, "in_progress");
        assert.equal(state.attempt_count, 1);
    });
});

test("an expired outbox processing lease can be reclaimed after an interrupted worker", async () => {
    const state = createEvent({
        event_status: "processing",
        lock_token: "expired-lock",
        leaseWaitSeconds: 0
    });

    await withPoolState(state, async () => {
        const { claimOutboxEventForProcessing } =
            await import("../src/models/backgroundJobOutboxModel.js");
        const recovered = await claimOutboxEventForProcessing(state.event_id);

        assert.equal(recovered.state, "claimed");
        assert.notEqual(recovered.event.lock_token, "expired-lock");
        assert.equal(state.attempt_count, 1);
    });
});

test("no available delivery partner schedules a bounded-backoff retry", async () => {
    const state = createEvent();

    await withPoolState(state, async () => {
        const result = await processOutboxEvent(state.event_id, {
            assignDelivery: async () => null
        });

        assert.deepEqual(result, {
            state: "retrying",
            reason: "no_available_partner"
        });
        assert.equal(state.event_status, "retrying");
        assert.equal(state.last_error_code, "NO_AVAILABLE_DELIVERY_PARTNER");
        assert.ok(state.next_attempt_delay <= 900);
    }, async (sql) => {
            if (sql.includes("FROM shop_orders")) return [[{ id: 24 }], []];
            return [{ affectedRows: 1 }, []];
        });
});

test("no partner failure reaches a bounded terminal event before reconciliation reconsiders", async () => {
    const state = createEvent({ attempt_count: 19 });

    await withPoolState(state, async () => {
        const result = await processOutboxEvent(state.event_id, {
            assignDelivery: async () => null
        });

        assert.deepEqual(result, {
            state: "failed",
            reason: "attempt_limit_reached",
            assigned: false
        });
        assert.equal(state.event_status, "failed");
        assert.equal(
            state.last_error_code,
            "NO_AVAILABLE_DELIVERY_PARTNER"
        );
        assert.equal(state.next_attempt_delay, 900);
    }, async (sql) => {
        if (sql.includes("FROM shop_orders")) return [[{ id: 24 }], []];
        return [{ affectedRows: 1 }, []];
    });
});

test("technical delivery assignment failures reach the same bounded terminal state", async () => {
    const state = createEvent({ attempt_count: 19 });

    await withPoolState(state, async () => {
        const result = await processOutboxEvent(state.event_id, {
            assignDelivery: async () => {
                throw new Error("database assignment failure");
            }
        });

        assert.deepEqual(result, {
            state: "failed",
            reason: "attempt_limit_reached",
            assigned: false
        });
        assert.equal(state.event_status, "failed");
        assert.equal(
            state.last_error_code,
            "DELIVERY_ASSIGNMENT_PROCESSING_FAILED"
        );
        assert.equal(state.next_attempt_delay, 900);
    });
});

test("individual delivery assignment errors are observable and retained for retry", async () => {
    const state = createEvent();
    const originalError = console.error;
    const errors = [];
    console.error = (...args) => errors.push(args);

    try {
        await withPoolState(state, async () => {
            const result = await processOutboxEvent(state.event_id, {
                assignDelivery: async () => {
                    throw new Error("database assignment failure");
                }
            });

            assert.deepEqual(result, { state: "retrying" });
            assert.equal(state.event_status, "retrying");
            assert.equal(
                state.last_error_code,
                "BACKGROUND_EVENT_PROCESSING_FAILED"
            );
            assert.match(errors[0][0], /processing failed/);
        });
    } finally {
        console.error = originalError;
    }
});

test("delivery eligibility and its outbox event commit in the same transaction", async () => {
    const originalGetConnection = pool.getConnection;
    const statements = [];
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
        execute: async (sql) => {
            statements.push(sql);
            if (sql.includes("FROM shop_orders so") && sql.includes("FOR UPDATE")) {
                return [[{
                    id: 24,
                    order_status: "processing",
                    delivery_status: "pending"
                }], []];
            }
            if (sql.includes("INSERT INTO background_job_outbox")) {
                return [{ insertId: 92 }, []];
            }
            return [{ affectedRows: 1 }, []];
        }
    });

    try {
        await updateOwnerOrderStatus(7, 24, "ready_for_pickup");
        const outboxInsert = statements.findIndex((sql) =>
            String(sql).includes("INSERT INTO background_job_outbox")
        );
        assert.equal(committed, true);
        assert.equal(rolledBack, false);
        assert.ok(outboxInsert > statements.indexOf("BEGIN"));
        assert.ok(outboxInsert < statements.indexOf("COMMIT"));
    } finally {
        pool.getConnection = originalGetConnection;
    }
});

test("delivery state rolls back when the transactional outbox insert fails", async () => {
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
            if (sql.includes("FROM shop_orders so") && sql.includes("FOR UPDATE")) {
                return [[{
                    id: 24,
                    order_status: "processing",
                    delivery_status: "pending"
                }], []];
            }
            if (sql.includes("INSERT INTO background_job_outbox")) {
                throw new Error("outbox unavailable");
            }
            return [{ affectedRows: 1 }, []];
        }
    });

    try {
        await assert.rejects(
            updateOwnerOrderStatus(7, 24, "ready_for_pickup"),
            /outbox unavailable/
        );
        assert.equal(rolledBack, true);
    } finally {
        pool.getConnection = originalGetConnection;
    }
});
