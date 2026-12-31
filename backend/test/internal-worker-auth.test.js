import test from "node:test";
import assert from "node:assert/strict";
import { authorizeInternalWorker } from "../src/middleware/internalWorkerAuth.js";

const invoke = (authorization) => {
    let statusCode = 200;
    let responseBody;
    let nextCalls = 0;
    const headers = authorization === undefined
        ? {}
        : { authorization };
    const req = {
        get: (name) => headers[name.toLowerCase()]
    };
    const res = {
        status(code) {
            statusCode = code;
            return this;
        },
        json(body) {
            responseBody = body;
            return this;
        }
    };

    authorizeInternalWorker(req, res, () => {
        nextCalls += 1;
    });

    return { statusCode, responseBody, nextCalls };
};

test("internal worker rejects requests when CRON_SECRET is missing", () => {
    const originalSecret = process.env.CRON_SECRET;
    delete process.env.CRON_SECRET;

    try {
        const result = invoke("Bearer anything");
        assert.equal(result.statusCode, 503);
        assert.equal(result.responseBody.success, false);
        assert.equal(result.nextCalls, 0);
    } finally {
        if (originalSecret === undefined) delete process.env.CRON_SECRET;
        else process.env.CRON_SECRET = originalSecret;
    }
});

test("internal worker rejects missing and invalid Authorization headers", () => {
    const originalSecret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "worker-secret";

    try {
        assert.equal(invoke(undefined).statusCode, 401);
        assert.equal(invoke("worker-secret").statusCode, 401);
        assert.equal(invoke("Bearer wrong-secret").statusCode, 401);
        assert.equal(invoke("Bearer worker-secret ").statusCode, 401);
        const authorized = invoke("Bearer worker-secret");
        assert.equal(authorized.statusCode, 200);
        assert.equal(authorized.nextCalls, 1);
    } finally {
        if (originalSecret === undefined) delete process.env.CRON_SECRET;
        else process.env.CRON_SECRET = originalSecret;
    }
});
