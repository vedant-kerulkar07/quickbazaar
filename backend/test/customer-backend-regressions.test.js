import assert from "node:assert/strict";
import test from "node:test";

import pool from "../src/config/database.js";
import {
    getMyPaymentDetails,
    getMyPaymentHistory
} from "../src/controllers/paymentHistoryController.js";
import transporter from "../src/config/email.js";
import {
    createOrGetPendingPayment
} from "../src/models/paymentModel.js";
import { createCustomerOrder } from "../src/models/orderModel.js";
import { getCustomerDeliveryTracking } from "../src/models/customerDeliveryTrackingModel.js";
import {
    updateCustomerAddressService,
    validateAddressData
} from "../src/services/customerAddressService.js";
import { deleteCustomerAddress } from "../src/models/customerAddressModel.js";
import { getCustomerRefundDetails } from "../src/models/refundModel.js";
import {
    getMyCustomerNotifications
} from "../src/controllers/customerNotificationController.js";
import { getMyRefunds } from "../src/controllers/customerRefundController.js";
import {
    createCustomerOrderService
} from "../src/services/orderService.js";
import { forgotPasswordService } from "../src/services/passwordResetService.js";
import crypto from "node:crypto";
import { updateMyProfileService } from "../src/services/profileService.js";

const responseStub = () => ({
    statusCode: null,
    body: null,
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    }
});

test("payment history and detail use authenticated customer ID", async () => {
    const originalExecute = pool.execute;
    const calls = [];
    pool.execute = async (sql, values) => {
        calls.push({ sql, values });
        return [[], []];
    };

    try {
        const historyResponse = responseStub();
        await getMyPaymentHistory(
            { user: { user_id: 47 } },
            historyResponse
        );

        const detailResponse = responseStub();
        await getMyPaymentDetails(
            {
                user: { user_id: 47 },
                params: { paymentId: "9" }
            },
            detailResponse
        );

        assert.deepEqual(calls[0].values, [47]);
        assert.match(calls[0].sql, /p\.customer_id\s*=\s*\?/);
        assert.deepEqual(calls[1].values, [9, 47]);
        assert.match(calls[1].sql, /p\.customer_id\s*=\s*\?/);
        assert.equal(historyResponse.statusCode, 200);
        assert.equal(detailResponse.statusCode, 404);
    } finally {
        pool.execute = originalExecute;
    }
});

test("payment retries reuse a created Razorpay order and payment row", async () => {
    const originalGetConnection = pool.getConnection;
    let paymentRow = null;
    let providerCreates = 0;
    let inserts = 0;

    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: async (sql, values = []) => {
            if (sql.includes("FROM orders")) {
                return [[{
                    id: 8,
                    order_number: "QB-8",
                    total_amount: "125.00",
                    payment_method: "online",
                    payment_status: "pending",
                    order_status: "pending"
                }], []];
            }
            if (sql.includes("FROM payments")) {
                return [paymentRow ? [paymentRow] : [], []];
            }
            if (sql.includes("INSERT INTO payments")) {
                inserts += 1;
                paymentRow = {
                    razorpay_order_id: "rzp_order_8",
                    amount: "125.00",
                    currency: "INR"
                };
                return [{ insertId: inserts }, []];
            }
            throw new Error(`Unexpected SQL in test: ${sql}`);
        }
    });

    try {
        const createRazorpayOrder = async () => {
            providerCreates += 1;
            return {
                id: "rzp_order_8",
                amount: 12500,
                currency: "INR"
            };
        };

        const first = await createOrGetPendingPayment({
            orderId: 8,
            customerId: 47,
            createRazorpayOrder
        });
        const retry = await createOrGetPendingPayment({
            orderId: 8,
            customerId: 47,
            createRazorpayOrder
        });

        assert.equal(first.razorpayOrder.id, "rzp_order_8");
        assert.equal(retry.razorpayOrder.id, "rzp_order_8");
        assert.equal(providerCreates, 1);
        assert.equal(inserts, 1);
    } finally {
        pool.getConnection = originalGetConnection;
    }
});

test("checkout locks and consumes cart so a retry cannot create a second order", async () => {
    const originalGetConnection = pool.getConnection;
    let cartHasItems = true;
    let orderInserts = 0;
    let cartLockQuerySeen = false;

    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: async (sql, values = []) => {
            if (sql.includes("FROM carts") && sql.includes("FOR UPDATE")) {
                cartLockQuerySeen = true;
                return [[{ id: 2 }], []];
            }
            if (
                sql.includes("SELECT ci.product_id") &&
                sql.includes("FROM cart_items ci")
            ) {
                return [cartHasItems ? [{ product_id: 3 }] : [], []];
            }
            if (
                sql.includes("SELECT id, shop_id") &&
                sql.includes("FROM products")
            ) {
                return cartHasItems ? [[{ id: 3, shop_id: 4 }], []] : [[], []];
            }
            if (sql.includes("FROM shops") && /FOR UPDATE/i.test(sql)) {
                return [[{
                    id: 4,
                    shop_name: "Shop",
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
            if (sql.includes("FROM shop_holidays")) {
                return [[], []];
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
            if (sql.trimStart().startsWith("DELETE FROM cart_items")) {
                cartHasItems = false;
                return [{ affectedRows: 1 }, []];
            }
            if (
                sql.includes("FROM cart_items") &&
                sql.includes("LEFT JOIN product_verifications pv")
            ) {
                assert.match(sql, /LEFT JOIN product_verifications pv/);
                assert.match(sql, /pv\.revision_hash\s*=\s*p\.verification_revision_hash/);
                assert.match(sql, /FOR UPDATE/);
                return [cartHasItems ? [{
                    product_id: 3,
                    quantity: 1,
                    shop_id: 4,
                    product_name: "Rice",
                    product_image: null,
                    unit: "kg",
                    price: "50.00",
                    discount_price: null,
                    stock_quantity: 5,
                    product_status: "active",
                    is_verification_approved: 1,
                    shop_name: "Shop",
                    shop_status: "active",
                    shop_accepting_orders: 1
                }] : [], []];
            }
            if (sql.includes("INSERT INTO orders")) {
                orderInserts += 1;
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
            throw new Error(`Unexpected SQL in test: ${sql}`);
        }
    });

    try {
        await createCustomerOrder(47, 12, "cod", null, async () => {});
        await assert.rejects(
            createCustomerOrder(47, 12, "cod", null, async () => {}),
            /CART_EMPTY/
        );
        assert.equal(cartLockQuerySeen, true);
        assert.equal(orderInserts, 1);
    } finally {
        pool.getConnection = originalGetConnection;
    }
});

test("checkout rejects a closed shop using the locked cart contents", async () => {
    const originalExecute = pool.execute;
    let connectionRequested = false;
    pool.execute = async (sql) => {
        if (sql.includes("SELECT DISTINCT p.shop_id")) {
            return [[{ shop_id: 5 }], []];
        }
        if (sql.includes("FROM shops")) {
            return [[{
                id: 5,
                shop_name: "Closed shop",
                status: "active",
                availability_mode: "force_closed",
                accepting_orders: 1,
                temporary_closed_until: null,
                temporary_close_reason: null,
                preparation_time: 20,
                timezone: "Asia/Kolkata"
            }], []];
        }
        if (sql.includes("FROM shop_holidays")) {
            return [[], []];
        }
        throw new Error(`Unexpected SQL in test: ${sql}`);
    };
    const originalGetConnection = pool.getConnection;
    pool.getConnection = async () => {
        connectionRequested = true;
        return {
            beginTransaction: async () => {},
            commit: async () => {},
            rollback: async () => {},
            release: () => {},
            execute: async (sql, values = []) => {
                if (sql.includes("FROM carts")) return [[{ id: 2 }], []];
                if (
                    sql.includes("SELECT ci.product_id") &&
                    sql.includes("FROM cart_items ci")
                ) return [[{ product_id: 3 }], []];
                if (
                    sql.includes("SELECT id, shop_id") &&
                    sql.includes("FROM products")
                ) return [[{ id: 3, shop_id: 5 }], []];
                if (sql.includes("FROM shops") && /FOR UPDATE/i.test(sql)) {
                    return [[{
                        id: 5,
                        shop_name: "Closed shop",
                        status: "active",
                        availability_mode: "force_closed",
                        accepting_orders: 1,
                        temporary_closed_until: null,
                        temporary_close_reason: null,
                        preparation_time: 20,
                        timezone: "Asia/Kolkata",
                        latitude: 18.52,
                        longitude: 73.85
                    }], []];
                }
                if (sql.includes("FROM shop_holidays")) {
                    return [[], []];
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
                if (
                    sql.includes("FROM cart_items") &&
                    sql.includes("LEFT JOIN product_verifications pv")
                ) {
                    return [[{
                        product_id: 3,
                        quantity: 1,
                        shop_id: 5,
                        product_name: "Rice",
                        product_image: null,
                        unit: "kg",
                        price: "50.00",
                        discount_price: null,
                        stock_quantity: 5,
                        product_status: "active",
                        is_verification_approved: 1,
                        shop_name: "Closed shop",
                        shop_status: "active",
                        shop_accepting_orders: 1
                    }], []];
                }
                throw new Error(`Unexpected SQL in test: ${sql}`);
            }
        };
    };

    try {
        await assert.rejects(
            createCustomerOrderService(47, { address_id: 12 }),
            (error) => error.statusCode === 409
        );
        assert.equal(connectionRequested, true);
    } finally {
        pool.execute = originalExecute;
        pool.getConnection = originalGetConnection;
    }
});

test("checkout blocks an address with missing delivery coordinates", async () => {
    const originalGetConnection = pool.getConnection;
    let insertedOrder = false;
    let rolledBack = false;
    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => { rolledBack = true; },
        release: () => {},
        execute: async (sql) => {
            if (sql.includes("FROM carts")) return [[{ id: 2 }], []];
            if (sql.includes("FROM customer_addresses")) {
                return [[{
                    full_name: "Customer",
                    phone: "9876543210",
                    address_line: "1 Main Road",
                    landmark: null,
                    city: "Ahilyanagar",
                    state: "Maharashtra",
                    postal_code: "414001",
                    latitude: null,
                    longitude: null
                }], []];
            }
            if (sql.includes("INSERT INTO orders")) insertedOrder = true;
            throw new Error(`Unexpected SQL in test: ${sql}`);
        }
    });

    try {
        await assert.rejects(
            createCustomerOrder(47, 12, "cod", null, async () => {}),
            /ADDRESS_LOCATION_MISSING/
        );
        assert.equal(rolledBack, true);
        assert.equal(insertedOrder, false);
    } finally {
        pool.getConnection = originalGetConnection;
    }
});

test("tracking query keeps shop, customer and partner coordinates from their own records", async () => {
    const originalExecute = pool.execute;
    let query;
    const response = {
        shop_name: "Udau Kirana",
        shop_address: "Mukundnagar",
        shop_city: "Ahilyanagar",
        shop_latitude: 19.111163,
        shop_longitude: 74.7508695,
        delivery_latitude: 19.092952,
        delivery_longitude: 74.7493451,
        current_latitude: 19.105,
        current_longitude: 74.76,
        location_updated_at: new Date().toISOString(),
        location_status: "live"
    };
    pool.execute = async (sql, values) => {
        query = { sql, values };
        return [[response], []];
    };

    try {
        const tracking = await getCustomerDeliveryTracking(47, 31);
        assert.deepEqual(query.values, [31, 47]);
        assert.match(query.sql, /s\.latitude AS shop_latitude/);
        assert.match(query.sql, /s\.shop_name AS shop_name/);
        assert.match(query.sql, /s\.address_line AS shop_address/);
        assert.match(query.sql, /o\.delivery_latitude/);
        assert.match(query.sql, /dp\.current_latitude/);
        assert.equal(tracking.shop_latitude, 19.111163);
        assert.equal(tracking.shop_longitude, 74.7508695);
        assert.equal(tracking.shop_name, "Udau Kirana");
        assert.equal(tracking.shop_address, "Mukundnagar");
        assert.equal(tracking.shop_city, "Ahilyanagar");
        assert.equal(tracking.delivery_latitude, 19.092952);
        assert.equal(tracking.delivery_longitude, 74.7493451);
        assert.equal(tracking.current_latitude, 19.105);
        assert.equal(tracking.current_longitude, 74.76);
    } finally {
        pool.execute = originalExecute;
    }
});

test("address partial updates retain existing type/default and stay owner-scoped", async () => {
    const originalExecute = pool.execute;
    const originalGetConnection = pool.getConnection;
    let updateValues;
    let otherDefaultsCleared = false;

    const existing = {
        id: 20,
        customer_id: 47,
        full_name: "Customer",
        phone: "9876543210",
        address_type: "work",
        address_line: "1 Main Road",
        landmark: null,
        city: "Pune",
        state: "Maharashtra",
        postal_code: "411001",
        latitude: 19.092952,
        longitude: 74.7493451,
        is_default: 0
    };

    pool.execute = async (sql, values) => {
        assert.match(sql, /customer_id\s*=\s*\?/);
        assert.equal(values[0], 47);
        return [[{ ...existing, city: "New City", is_default: 1 }], []];
    };
    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: async (sql, values) => {
            if (sql.includes("FROM users")) return [[], []];
            if (sql.includes("FROM customer_addresses")) return [[{ id: 20 }], []];
            if (sql.includes("SET is_default = 0")) {
                otherDefaultsCleared = true;
                return [{ affectedRows: 1 }, []];
            }
            if (sql.includes("SET") && sql.includes("address_type = ?")) {
                updateValues = values;
                return [{ affectedRows: 1 }, []];
            }
            throw new Error(`Unexpected SQL in test: ${sql}`);
        }
    });

    try {
        await updateCustomerAddressService(47, 20, {
            city: "New City",
            latitude: 19.111163,
            longitude: 74.7508695,
            is_default: true
        });
        assert.equal(otherDefaultsCleared, true);
        assert.equal(updateValues[2], "work");
        assert.equal(updateValues[5], "New City");
        assert.equal(updateValues[8], 19.111163);
        assert.equal(updateValues[9], 74.7508695);
        assert.equal(updateValues[10], 1);
        assert.equal(updateValues[11], 47);

        pool.execute = async () => [[], []];
        await assert.rejects(
            updateCustomerAddressService(99, 20, { city: "Other city" }),
            (error) => error.statusCode === 404
        );
    } finally {
        pool.execute = originalExecute;
        pool.getConnection = originalGetConnection;
    }
});

test("Ahilyanagar customer addresses require and preserve their own valid coordinates", () => {
    const address = {
        full_name: "Customer",
        phone: "9876543210",
        address_type: "home",
        address_line: "Mukundnagar Main Road",
        landmark: "",
        city: "Ahilyanagar",
        state: "Maharashtra",
        postal_code: "414001",
        latitude: 19.111163,
        longitude: 74.7508695,
        is_default: true
    };

    assert.doesNotThrow(() => validateAddressData(address));
    assert.throws(
        () => validateAddressData({ ...address, latitude: null }),
        /Invalid latitude/
    );
    assert.throws(
        () => validateAddressData({ ...address, longitude: 181 }),
        /Invalid longitude/
    );
});

test("customer address location edits cannot omit replacement coordinates", async () => {
    const originalExecute = pool.execute;
    pool.execute = async () => [[{
        id: 20,
        customer_id: 47,
        full_name: "Customer",
        phone: "9876543210",
        address_type: "home",
        address_line: "1 Main Road",
        landmark: null,
        city: "Ahilyanagar",
        state: "Maharashtra",
        postal_code: "414001",
        latitude: 19.111163,
        longitude: 74.7508695,
        is_default: 0
    }], []];

    try {
        await assert.rejects(
            updateCustomerAddressService(47, 20, { city: "Pune" }),
            /Confirm the updated address location/
        );
    } finally {
        pool.execute = originalExecute;
    }
});

test("customer refund detail lookup is scoped to the authenticated customer", async () => {
    const originalExecute = pool.execute;
    let query;
    pool.execute = async (sql, values) => {
        query = { sql, values };
        return [[], []];
    };

    try {
        const refund = await getCustomerRefundDetails(14, 47);
        assert.equal(refund, null);
        assert.deepEqual(query.values, [14, 47]);
        assert.match(query.sql, /r\.customer_id\s*=\s*\?/);
    } finally {
        pool.execute = originalExecute;
    }
});

test("customer refund history is owner-scoped and paginated", async () => {
    const originalExecute = pool.execute;
    const calls = [];
    pool.execute = async (sql, values) => {
        calls.push({ sql, values });
        if (sql.includes("COUNT(*)")) return [[{ total: 12 }], []];
        return [[{ refund_id: 8 }], []];
    };

    try {
        const response = responseStub();
        await getMyRefunds(
            {
                user: { user_id: 47 },
                query: { page: "2", limit: "5" }
            },
            response
        );

        assert.deepEqual(calls[0].values, [47]);
        assert.match(calls[0].sql, /WHERE customer_id = \?/);
        assert.deepEqual(calls[1].values, [47, 5, 5]);
        assert.match(calls[1].sql, /LIMIT \? OFFSET \?/);
        assert.deepEqual(response.body.pagination, {
            total: 12,
            page: 2,
            limit: 5,
            totalPages: 3
        });
    } finally {
        pool.execute = originalExecute;
    }
});

test("deleting a default address does not silently promote another address", async () => {
    const originalGetConnection = pool.getConnection;
    const executedSql = [];
    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: async (sql) => {
            executedSql.push(sql);
            if (sql.includes("DELETE FROM customer_addresses")) {
                return [{ affectedRows: 1 }, []];
            }
            return [[], []];
        }
    });

    try {
        assert.equal(await deleteCustomerAddress(47, 20), true);
        assert.equal(
            executedSql.some((sql) => /UPDATE customer_addresses/i.test(sql)),
            false
        );
    } finally {
        pool.getConnection = originalGetConnection;
    }
});

test("customer notifications query only the authenticated customer's records", async () => {
    const originalExecute = pool.execute;
    const customerIds = [];
    pool.execute = async (_sql, values) => {
        customerIds.push(values[0]);
        return [[], []];
    };

    try {
        const response = responseStub();
        await getMyCustomerNotifications(
            { user: { user_id: 47 }, query: {} },
            response
        );
        assert.equal(response.statusCode, 200);
        assert.deepEqual(customerIds, [47, 47, 47, 47]);
    } finally {
        pool.execute = originalExecute;
    }
});

test("forgot password emails a short-lived reset link without returning its token", async () => {
    const originalExecute = pool.execute;
    const originalGetConnection = pool.getConnection;
    const originalSendMail = transporter.sendMail;
    const originalFrontendUrl = process.env.FRONTEND_URL;
    let storedTokenHash;
    let tokenExpiresAt;
    let sentMail;

    process.env.FRONTEND_URL = "https://quickbazaar.example/";
    pool.execute = async (sql) => {
        assert.match(sql, /FROM users/);
        return [[{
            id: 47,
            full_name: "Customer",
            email: "customer@example.com",
            status: "active"
        }], []];
    };
    pool.getConnection = async () => ({
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: async (sql, values) => {
            if (sql.includes("UPDATE password_reset_tokens")) {
                return [{ affectedRows: 0 }, []];
            }
            if (sql.includes("INSERT INTO password_reset_tokens")) {
                storedTokenHash = values[1];
                tokenExpiresAt = values[2];
                return [{ insertId: 99 }, []];
            }
            throw new Error(`Unexpected SQL in test: ${sql}`);
        }
    });

    transporter.sendMail = async (message) => {
        sentMail = message;
        return {};
    };

    try {
        const result = await forgotPasswordService({
            email: "customer@example.com"
        });
        const resetToken = sentMail.html.match(
            /reset-password\/([a-f0-9]{64})/
        )?.[1];

        assert.equal(result.resetToken, undefined);
        assert.equal(result.message.includes("If an active account exists"), true);
        assert.ok(resetToken);
        assert.equal(
            storedTokenHash,
            crypto.createHash("sha256").update(resetToken).digest("hex")
        );
        assert.notEqual(storedTokenHash, resetToken);
        assert.ok(tokenExpiresAt instanceof Date);
        assert.ok(tokenExpiresAt.getTime() <= Date.now() + 15 * 60 * 1000);
        assert.ok(tokenExpiresAt.getTime() > Date.now());
        assert.equal(sentMail.to, "customer@example.com");
    } finally {
        pool.execute = originalExecute;
        pool.getConnection = originalGetConnection;
        transporter.sendMail = originalSendMail;
        if (originalFrontendUrl === undefined) {
            delete process.env.FRONTEND_URL;
        } else {
            process.env.FRONTEND_URL = originalFrontendUrl;
        }
    }
});

test("customer profile updates cannot transfer verification to a new email", async () => {
    const originalExecute = pool.execute;
    let queries = 0;
    pool.execute = async () => {
        queries += 1;
        return [[{
            user_id: 47,
            full_name: "Customer",
            email: "old@example.com",
            phone: "9876543210",
            role: "customer"
        }], []];
    };

    try {
        await assert.rejects(
            updateMyProfileService(47, {
                full_name: "Customer",
                email: "new@example.com",
                phone: "9876543210"
            }),
            (error) => error.statusCode === 400
        );
        assert.equal(queries, 1);
    } finally {
        pool.execute = originalExecute;
    }
});
