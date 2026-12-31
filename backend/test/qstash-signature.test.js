import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import pool from "../src/config/database.js";
import app from "../src/app.js";
import { verifyQStashRequest } from "../src/routes/qstashWorkerRoutes.js";

const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");

const createSignature = ({ body, url, key }) => {
    const header = encode({ alg: "HS256", typ: "JWT" });
    const now = Math.floor(Date.now() / 1000);
    const bodyHash = crypto
        .createHash("sha256")
        .update(body)
        .digest("base64url");
    const payload = encode({
        iss: "Upstash",
        sub: url,
        exp: now + 300,
        nbf: now - 1,
        iat: now,
        jti: crypto.randomUUID(),
        body: bodyHash
    });
    const signed = `${header}.${payload}`;
    const signature = crypto
        .createHmac("sha256", key)
        .update(signed)
        .digest("base64url");
    return `${signed}.${signature}`;
};

const withQStashEnvironment = async (action) => {
    const names = [
        "QSTASH_CURRENT_SIGNING_KEY",
        "QSTASH_NEXT_SIGNING_KEY",
        "BACKEND_PUBLIC_URL"
    ];
    const original = Object.fromEntries(
        names.map((name) => [name, process.env[name]])
    );
    process.env.QSTASH_CURRENT_SIGNING_KEY = "test-current-key";
    process.env.QSTASH_NEXT_SIGNING_KEY = "test-next-key";
    process.env.BACKEND_PUBLIC_URL = "https://api.quickbazaar.example";
    try {
        await action();
    } finally {
        for (const name of names) {
            if (original[name] === undefined) delete process.env[name];
            else process.env[name] = original[name];
        }
    }
};

const invoke = async ({ body, signature, originalUrl }) => {
    const headers = {
        "upstash-signature": signature
    };
    const req = {
        body: Buffer.from(body),
        originalUrl,
        get: (name) => headers[name.toLowerCase()]
    };
    let statusCode = 200;
    let responseBody;
    let nextCalls = 0;
    const res = {
        status(code) {
            statusCode = code;
            return this;
        },
        json(value) {
            responseBody = value;
            return this;
        }
    };
    await verifyQStashRequest(req, res, () => {
        nextCalls += 1;
    });
    return { req, statusCode, responseBody, nextCalls };
};

test("QStash signature verification rejects missing signing configuration", async () => {
    const originalCurrent = process.env.QSTASH_CURRENT_SIGNING_KEY;
    const originalNext = process.env.QSTASH_NEXT_SIGNING_KEY;
    const originalBackendUrl = process.env.BACKEND_PUBLIC_URL;
    delete process.env.QSTASH_CURRENT_SIGNING_KEY;
    delete process.env.QSTASH_NEXT_SIGNING_KEY;
    process.env.BACKEND_PUBLIC_URL = "https://api.quickbazaar.example";

    try {
        const result = await invoke({
            body: "{}",
            signature: "invalid",
            originalUrl: "/api/internal/qstash/reconcile"
        });
        assert.equal(result.statusCode, 503);
        assert.equal(result.nextCalls, 0);
    } finally {
        if (originalCurrent === undefined) delete process.env.QSTASH_CURRENT_SIGNING_KEY;
        else process.env.QSTASH_CURRENT_SIGNING_KEY = originalCurrent;
        if (originalNext === undefined) delete process.env.QSTASH_NEXT_SIGNING_KEY;
        else process.env.QSTASH_NEXT_SIGNING_KEY = originalNext;
        if (originalBackendUrl === undefined) delete process.env.BACKEND_PUBLIC_URL;
        else process.env.BACKEND_PUBLIC_URL = originalBackendUrl;
    }
});

test("QStash signature verification rejects tampered bodies and endpoint URLs", async () => {
    await withQStashEnvironment(async () => {
        const body = "{}";
        const url = "https://api.quickbazaar.example/api/internal/qstash/reconcile";
        const signature = createSignature({
            body,
            url,
            key: process.env.QSTASH_CURRENT_SIGNING_KEY
        });

        const tampered = await invoke({
            body: '{"changed":true}',
            signature,
            originalUrl: "/api/internal/qstash/reconcile"
        });
        assert.equal(tampered.statusCode, 401);
        assert.equal(tampered.nextCalls, 0);

        const wrongUrl = await invoke({
            body,
            signature,
            originalUrl: "/api/internal/qstash/events"
        });
        assert.equal(wrongUrl.statusCode, 401);
        assert.equal(wrongUrl.nextCalls, 0);
    });
});

test("QStash verifies the exact raw body and acknowledges repeated signatures", async () => {
    await withQStashEnvironment(async () => {
        const originalExecute = pool.execute;
        let writes = 0;
        pool.execute = async () => {
            writes += 1;
            return [{ affectedRows: writes === 1 ? 1 : 0 }, []];
        };
        const body = '{"kind":"reconcile"}';
        const url = "https://api.quickbazaar.example/api/internal/qstash/reconcile";
        const signature = createSignature({
            body,
            url,
            key: process.env.QSTASH_CURRENT_SIGNING_KEY
        });

        try {
            const first = await invoke({
                body,
                signature,
                originalUrl: "/api/internal/qstash/reconcile"
            });
            const repeated = await invoke({
                body,
                signature,
                originalUrl: "/api/internal/qstash/reconcile"
            });

            assert.equal(first.statusCode, 200);
            assert.equal(first.nextCalls, 1);
            assert.equal(first.req.qstashReplay, false);
            assert.equal(repeated.statusCode, 200);
            assert.equal(repeated.nextCalls, 1);
            assert.equal(repeated.req.qstashReplay, true);
            assert.deepEqual(first.req.qstashBody, { kind: "reconcile" });
        } finally {
            pool.execute = originalExecute;
        }
    });
});

test("QStash routes verify raw POST bodies before the global JSON and CSRF middleware", async () => {
    const originalExecute = pool.execute;
    const originalGetConnection = pool.getConnection;
    const originalCurrent = process.env.QSTASH_CURRENT_SIGNING_KEY;
    const originalNext = process.env.QSTASH_NEXT_SIGNING_KEY;
    const originalBackendUrl = process.env.BACKEND_PUBLIC_URL;
    process.env.QSTASH_CURRENT_SIGNING_KEY = "test-current-key";
    process.env.QSTASH_NEXT_SIGNING_KEY = "test-next-key";

    pool.execute = async (sql) => {
        if (sql.includes("INSERT IGNORE INTO background_job_qstash_signatures")) {
            return [{ affectedRows: 1 }, []];
        }
        throw new Error(`Unexpected pool query: ${sql}`);
    };
    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: async (sql) => {
            if (sql.includes("FROM background_job_outbox")) {
                return [[{
                    id: 91,
                    event_id: "8a89109d-14d1-4eb6-84d4-8e92d09c4d18",
                    event_type: "delivery_assignment",
                    aggregate_id: 24,
                    aggregate_version: null,
                    event_status: "completed",
                    wait_seconds: 0,
                    lease_wait_seconds: 0
                }], []];
            }
            throw new Error(`Unexpected outbox query: ${sql}`);
        }
    });

    const server = app.listen(0, "127.0.0.1");
    try {
        await new Promise((resolve) => server.once("listening", resolve));
        const address = server.address();
        process.env.BACKEND_PUBLIC_URL = `http://localhost:${address.port}`;
        const body = JSON.stringify({
            eventId: "8a89109d-14d1-4eb6-84d4-8e92d09c4d18"
        });
        const url =
            `${process.env.BACKEND_PUBLIC_URL}/api/internal/qstash/events`;
        const signature = createSignature({
            body,
            url,
            key: process.env.QSTASH_CURRENT_SIGNING_KEY
        });
        const response = await fetch(
            `http://127.0.0.1:${address.port}/api/internal/qstash/events`,
            {
                method: "POST",
                headers: {
                    "content-type": "application/json",
                    "upstash-signature": signature
                },
                body
            }
        );

        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), {
            success: true,
            data: { state: "duplicate" }
        });
    } finally {
        await new Promise((resolve, reject) =>
            server.close((error) => error ? reject(error) : resolve())
        );
        pool.execute = originalExecute;
        pool.getConnection = originalGetConnection;
        if (originalCurrent === undefined) delete process.env.QSTASH_CURRENT_SIGNING_KEY;
        else process.env.QSTASH_CURRENT_SIGNING_KEY = originalCurrent;
        if (originalNext === undefined) delete process.env.QSTASH_NEXT_SIGNING_KEY;
        else process.env.QSTASH_NEXT_SIGNING_KEY = originalNext;
        if (originalBackendUrl === undefined) delete process.env.BACKEND_PUBLIC_URL;
        else process.env.BACKEND_PUBLIC_URL = originalBackendUrl;
    }
});
