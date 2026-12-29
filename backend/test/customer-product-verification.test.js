import assert from "node:assert/strict";
import test from "node:test";

import pool from "../src/config/database.js";
import {
    getCustomerProducts,
    getCustomerProductById
} from "../src/models/customerProductModel.js";
import {
    getCartItems
} from "../src/models/cartModel.js";
import { createCustomerOrder } from "../src/models/orderModel.js";
import {
    addProductToCartService,
    updateCartItemQuantityService
} from "../src/services/cartService.js";
import {
    CUSTOMER_PRODUCT_VERIFICATION_SQL,
    isCustomerProductRevisionApproved
} from "../src/utils/customerProductVerification.js";

const verificationStatuses = [
    "PENDING_AI",
    "AI_PROCESSING",
    "AUTO_APPROVED",
    "NEEDS_ADMIN_REVIEW",
    "ADMIN_APPROVED",
    "ADMIN_REJECTED",
    "CORRECTION_REQUESTED",
    "AI_FAILED"
];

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

const approvedCartItem = (overrides = {}) => ({
    product_id: 17,
    quantity: 1,
    shop_id: 8,
    product_name: "Tea",
    product_image: null,
    unit: "pack",
    price: "50.00",
    discount_price: null,
    stock_quantity: 5,
    product_status: "active",
    is_verification_approved: 1,
    shop_name: "Local shop",
    shop_status: "active",
    shop_accepting_orders: 1,
    ...overrides
});

const createOrderConnection = ({
    cartItems,
    onCartItemsRead = async () => {}
}) => {
    const statements = [];
    return {
        statements,
        connection: {
            beginTransaction: async () => {},
            commit: async () => {},
            rollback: async () => {},
            release: () => {},
            execute: async (sql, values = []) => {
                statements.push(sql);
                if (sql.includes("FROM carts") && sql.includes("FOR UPDATE")) {
                    return [[{ id: 2 }], []];
                }
                if (
                    sql.includes("SELECT ci.product_id") &&
                    sql.includes("FROM cart_items ci")
                ) {
                    await onCartItemsRead();
                    return [cartItems.map((item) => ({
                        product_id: item.product_id
                    })), []];
                }
                if (
                    sql.includes("SELECT id, shop_id") &&
                    sql.includes("FROM products")
                ) {
                    return [[...new Map(cartItems.map((item) => [
                        item.product_id,
                        { id: item.product_id, shop_id: item.shop_id }
                    ])).values()], []];
                }
                if (sql.includes("FROM shops") && /FOR UPDATE/i.test(sql)) {
                    const shopId = Number(values[0]);
                    return [[{
                        id: shopId,
                        shop_name: "Local shop",
                        status: "active",
                        availability_mode: "force_open",
                        accepting_orders: 1,
                        temporary_closed_until: null,
                        temporary_close_reason: null,
                        preparation_time: 20,
                        timezone: "Asia/Kolkata",
                        latitude: 18.52,
                        longitude: 73.85
                    }], []];
                }
                if (sql.includes("FROM customer_addresses")) {
                    return [[{
                        full_name: "Customer",
                        phone: "9876543210",
                        address_line: "1 Main Road",
                        landmark: null,
                        city: "Pune",
                        state: "Maharashtra",
                        postal_code: "411001",
                        latitude: 19.092952,
                        longitude: 74.7493451
                    }], []];
                }
                if (sql.includes("FROM cart_items")) {
                    await onCartItemsRead();
                    return [cartItems, []];
                }
                if (sql.includes("INSERT INTO orders")) {
                    return [{ insertId: 21 }, []];
                }
                if (sql.includes("INSERT INTO shop_orders")) {
                    return [{ insertId: 31 }, []];
                }
                if (sql.includes("INSERT INTO shop_order_items")) {
                    return [{ insertId: 41 }, []];
                }
                if (sql.includes("UPDATE products")) {
                    return [{ affectedRows: 1 }, []];
                }
                if (sql.includes("DELETE FROM cart_items")) {
                    return [{ affectedRows: 1 }, []];
                }
                throw new Error(`Unexpected SQL in test: ${sql}`);
            }
        }
    };
};

test("only approved current revisions are customer-visible", () => {
    const revisionHash = "a".repeat(64);
    for (const status of verificationStatuses) {
        assert.equal(
            isCustomerProductRevisionApproved(
                status,
                1,
                1,
                revisionHash,
                revisionHash
            ),
            status === "AUTO_APPROVED" || status === "ADMIN_APPROVED",
            `${status} visibility`
        );
    }
    assert.equal(
        isCustomerProductRevisionApproved(
            "AUTO_APPROVED",
            1,
            2,
            revisionHash,
            revisionHash
        ),
        false
    );
    assert.equal(
        isCustomerProductRevisionApproved(
            "AUTO_APPROVED",
            1,
            1,
            null,
            revisionHash
        ),
        false
    );
    assert.equal(
        isCustomerProductRevisionApproved(
            "ADMIN_APPROVED",
            1,
            1,
            revisionHash,
            "b".repeat(64)
        ),
        false
    );
});

test("home, listing, search and category results share approved-revision SQL filters", async () => {
    const statements = [];
    await withPoolExecute(async (sql, values) => {
        statements.push({ sql, values });
        if (sql.includes("COUNT(*)")) return [[{ total: 1 }], []];
        return [[{ product_id: 17, product_name: "Tea" }], []];
    }, async () => {
        await getCustomerProducts({});
        await getCustomerProducts({
            search: "tea",
            categoryId: 4
        });
    });

    assert.equal(statements.length, 4);
    for (const { sql } of statements) {
        assert.match(sql, /INNER JOIN product_verifications pv/);
        assert.match(sql, /pv\.verification_status IN \('AUTO_APPROVED', 'ADMIN_APPROVED'\)/);
        assert.match(sql, /pv\.revision_number = p\.verification_revision_number/);
        assert.match(sql, /pv\.revision_hash = p\.verification_revision_hash/);
    }
    assert.deepEqual(statements[2].values, ["%tea%", "%tea%", 4]);
    assert.deepEqual(statements[3].values, ["%tea%", "%tea%", 4, 10, 0]);
});

test("direct product details return not found unless its current revision is approved", async () => {
    const statements = [];
    const product = await withPoolExecute(async (sql, values) => {
        statements.push({ sql, values });
        return [[], []];
    }, () => getCustomerProductById(17));

    assert.equal(product, null);
    assert.equal(statements.length, 1);
    assert.deepEqual(statements[0].values, [17]);
    assert.match(statements[0].sql, /INNER JOIN product_verifications pv/);
    assert.match(statements[0].sql, new RegExp(
        CUSTOMER_PRODUCT_VERIFICATION_SQL
            .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
            .replace(/\s+/g, "\\s+")
    ));
});

test("cart reads retain newly unavailable items and do not expose AI or Admin details", async () => {
    let query;
    const item = {
        cart_item_id: 5,
        product_id: 17,
        quantity: 2,
        is_available: 0,
        availability_message: "This product is currently unavailable for purchase."
    };
    const rows = await withPoolExecute(async (sql) => {
        query = sql;
        return [[item], []];
    }, () => getCartItems(47));

    assert.equal(rows.length, 1);
    assert.equal(rows[0].quantity, 2);
    assert.equal(rows[0].is_available, 0);
    assert.match(rows[0].availability_message, /unavailable/);
    assert.match(query, /LEFT JOIN product_verifications pv/);
    assert.match(query, /AS is_available/);
    assert.doesNotMatch(query, /ai_score|ai_result_json|admin_note/i);
});

test("unapproved products cannot be added to cart", async () => {
    const statements = [];
    let rolledBack = false;
    const connection = {
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {
            rolledBack = true;
        },
        release: () => {},
        execute: async (sql, values = []) => {
            statements.push(sql);
            if (sql.includes("SELECT id") && sql.includes("FROM carts")) {
                return [[{ id: 2 }], []];
            }
            if (
                sql.includes("SELECT id, shop_id") &&
                sql.includes("FROM products")
            ) {
                return [[{ id: 17, shop_id: 8 }], []];
            }
            if (sql.includes("FROM shops") && /FOR UPDATE/i.test(sql)) {
                return [[{
                    id: 8,
                    status: "active",
                    latitude: 18.52,
                    longitude: 73.85
                }], []];
            }
            if (sql.includes("FROM products p")) {
                return [[{
                    id: 17,
                    shop_id: 8,
                    status: "active",
                    shop_status: "active",
                    stock_quantity: 5,
                    is_verification_approved: 0
                }], []];
            }
            return [{ affectedRows: 1 }, []];
        }
    };

    await withPoolConnection(async () => connection, async () => {
        await assert.rejects(
            addProductToCartService(47, 17, 1),
            (error) =>
                error.statusCode === 409 &&
                /not currently approved/.test(error.message)
        );
    });

    assert.equal(rolledBack, true);
    assert.ok(statements.some((sql) => /FOR UPDATE/i.test(sql)));
    assert.equal(statements.some((sql) => /INSERT INTO cart_items/i.test(sql)), false);
    assert.equal(statements.some((sql) => /UPDATE cart_items/i.test(sql)), false);
});

test("an existing unavailable cart item cannot have its quantity changed", async () => {
    const statements = [];
    let rolledBack = false;
    const connection = {
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {
            rolledBack = true;
        },
        release: () => {},
        execute: async (sql, values = []) => {
            statements.push(sql);
            if (sql.includes("FROM carts") && /FOR UPDATE/i.test(sql)) {
                return [[{ id: 2 }], []];
            }
            if (
                sql.includes("SELECT ci.product_id") &&
                sql.includes("FROM cart_items ci")
            ) {
                return [[{ product_id: 17 }], []];
            }
            if (
                sql.includes("SELECT id, shop_id") &&
                sql.includes("FROM products")
            ) {
                return [[{ id: 17, shop_id: 8 }], []];
            }
            if (sql.includes("FROM shops") && /FOR UPDATE/i.test(sql)) {
                return [[{
                    id: 8,
                    status: "active",
                    latitude: 18.52,
                    longitude: 73.85
                }], []];
            }
            if (sql.includes("FROM cart_items ci")) {
                if (!sql.includes("LEFT JOIN product_verifications pv")) {
                    return [[{ product_id: 17 }], []];
                }
                return [[{
                    id: 5,
                    shop_id: 8,
                    cart_id: 2,
                    quantity: 2,
                    stock_quantity: 5,
                    product_status: "active",
                    shop_status: "active",
                    is_verification_approved: 0
                }], []];
            }
            return [{ affectedRows: 1 }, []];
        }
    };

    await withPoolConnection(async () => connection, async () => {
        await assert.rejects(
            updateCartItemQuantityService(47, 5, 3),
            (error) =>
                error.statusCode === 409 &&
                /not currently approved/.test(error.message)
        );
    });

    assert.equal(rolledBack, true);
    assert.equal(statements.some((sql) => /UPDATE cart_items/i.test(sql)), false);
});

test("final order creation locks and rejects an unapproved revision before inserting orders", async () => {
    const fake = createOrderConnection({
        cartItems: [approvedCartItem({ is_verification_approved: 0 })]
    });
    await withPoolConnection(
        async () => fake.connection,
        async () => assert.rejects(
            createCustomerOrder(47, 12, "cod", null, async () => {}),
            /PRODUCT_VERIFICATION_REQUIRED/
        )
    );

    const cartQuery = fake.statements.find((sql) =>
        sql.includes("FROM cart_items") &&
        sql.includes("LEFT JOIN product_verifications pv")
    );
    assert.match(cartQuery, /LEFT JOIN product_verifications pv/);
    assert.match(cartQuery, /pv\.revision_number\s*=\s*p\.verification_revision_number/);
    assert.match(cartQuery, /pv\.revision_hash\s*=\s*p\.verification_revision_hash/);
    assert.match(cartQuery, /FOR UPDATE/);
    assert.equal(fake.statements.some((sql) => sql.includes("INSERT INTO orders")), false);
});

test("a verification change before the final locked read prevents order creation", async () => {
    let signalCartRead;
    let releaseCartRead;
    const cartReadStarted = new Promise((resolve) => {
        signalCartRead = resolve;
    });
    const cartReadGate = new Promise((resolve) => {
        releaseCartRead = resolve;
    });
    const cartItem = approvedCartItem();
    const fake = createOrderConnection({
        cartItems: [cartItem],
        onCartItemsRead: async () => {
            signalCartRead();
            await cartReadGate;
            cartItem.is_verification_approved = 0;
        }
    });

    const orderAttempt = withPoolConnection(
        async () => fake.connection,
        () => createCustomerOrder(47, 12, "cod", null, async () => {})
    );
    await cartReadStarted;
    releaseCartRead();
    await assert.rejects(orderAttempt, /PRODUCT_VERIFICATION_REQUIRED/);

    assert.equal(fake.statements.some((sql) => sql.includes("INSERT INTO orders")), false);
    assert.ok(fake.statements.some((sql) =>
        sql.includes("FROM cart_items") && /FOR UPDATE/i.test(sql)
    ));
});
