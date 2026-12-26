import assert from "node:assert/strict";
import test from "node:test";

import pool from "../src/config/database.js";
import { removeCategory } from "../src/controllers/categoryController.js";

const withPoolExecute = async (execute, action) => {
    const originalExecute = pool.execute;
    pool.execute = execute;
    try {
        return await action();
    } finally {
        pool.execute = originalExecute;
    }
};

const createResponse = () => ({
    statusCode: null,
    body: null,
    status(statusCode) {
        this.statusCode = statusCode;
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    }
});

test("category deletion is rejected when products are associated", async () => {
    const statements = [];

    await withPoolExecute(async (sql, values) => {
        statements.push({ sql, values });
        if (sql.includes("FROM categories")) {
            return [[{ id: 7, category_name: "Produce" }], []];
        }
        if (sql.includes("FROM products")) {
            return [[{ 1: 1 }], []];
        }
        throw new Error(`Unexpected SQL in category deletion test: ${sql}`);
    }, async () => {
        const response = createResponse();
        await removeCategory({ params: { id: "7" } }, response);

        assert.equal(response.statusCode, 409);
        assert.equal(response.body.success, false);
        assert.match(response.body.message, /products associated/i);
        assert.equal(statements.length, 2);
        assert.ok(statements.every(({ values }) => values[0] === 7));
    });
});

test("category deletion succeeds when no products are associated", async () => {
    const statements = [];

    await withPoolExecute(async (sql, values) => {
        statements.push({ sql, values });
        if (sql.includes("FROM categories")) {
            return [[{ id: 7, category_name: "Produce" }], []];
        }
        if (sql.includes("FROM products")) {
            return [[], []];
        }
        if (sql.startsWith("DELETE FROM categories")) {
            return [{ affectedRows: 1 }, []];
        }
        throw new Error(`Unexpected SQL in category deletion test: ${sql}`);
    }, async () => {
        const response = createResponse();
        await removeCategory({ params: { id: "7" } }, response);

        assert.equal(response.statusCode, 200);
        assert.deepEqual(response.body, {
            success: true,
            message: "Category deleted successfully"
        });
        assert.equal(statements.length, 3);
        assert.match(statements[2].sql, /^DELETE FROM categories/);
    });
});
