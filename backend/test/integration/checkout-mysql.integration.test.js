import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test, { after, before, beforeEach } from "node:test";

import dotenv from "dotenv";
import mysql from "mysql2/promise";

import appPool from "../../src/config/database.js";
import { createCustomerOrderService } from "../../src/services/orderService.js";
import { addProductToCartService } from "../../src/services/cartService.js";
import { lockAndValidateShopCoverage } from "../../src/utils/orderCoverage.js";
import { createOrGetPendingPayment } from "../../src/models/paymentModel.js";
import { getOrdersReadyForAssignment } from "../../src/models/deliveryAssignmentModel.js";

dotenv.config();

const TEST_DATABASE = "quickbazaar_phase7_test";
const TEST_USER = "quickbazaar_phase7_user";
const TEST_PASSWORD = randomBytes(18).toString("hex");

let bootstrapConnection;
let testPool;
let originalExecute;
let originalGetConnection;

const isLocalHost = (host) =>
    ["localhost", "127.0.0.1", "::1"].includes(
        String(host || "").trim().toLowerCase()
    );

const ddl = [
    `CREATE TABLE users (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        full_name VARCHAR(100) NOT NULL,
        email VARCHAR(150) NOT NULL UNIQUE,
        phone VARCHAR(15) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        email_verified BOOLEAN NOT NULL DEFAULT TRUE
    ) ENGINE=InnoDB`,
    `CREATE TABLE customer_addresses (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        customer_id BIGINT UNSIGNED NOT NULL,
        full_name VARCHAR(100) NOT NULL,
        phone VARCHAR(15) NOT NULL,
        address_type VARCHAR(20) NOT NULL DEFAULT 'home',
        address_line VARCHAR(255) NOT NULL,
        landmark VARCHAR(255) NULL,
        city VARCHAR(100) NOT NULL,
        state VARCHAR(100) NOT NULL,
        postal_code VARCHAR(10) NOT NULL,
        latitude DECIMAL(10,7) NULL,
        longitude DECIMAL(10,7) NULL,
        is_default BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_customer_addresses_owner (customer_id, id),
        CONSTRAINT fk_address_customer FOREIGN KEY (customer_id) REFERENCES users(id)
    ) ENGINE=InnoDB`,
    `CREATE TABLE shops (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        shop_name VARCHAR(150) NOT NULL,
        shop_owner_id BIGINT UNSIGNED NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        availability_mode VARCHAR(20) NOT NULL DEFAULT 'business_hours',
        accepting_orders BOOLEAN NOT NULL DEFAULT TRUE,
        temporary_closed_until TIMESTAMP NULL,
        temporary_close_reason VARCHAR(255) NULL,
        preparation_time INT UNSIGNED NOT NULL DEFAULT 20,
        timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
        latitude DECIMAL(10,7) NULL,
        longitude DECIMAL(10,7) NULL,
        KEY idx_shops_status (status)
    ) ENGINE=InnoDB`,
    `CREATE TABLE shop_holidays (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        shop_id BIGINT UNSIGNED NOT NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        reason VARCHAR(255) NULL,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        KEY idx_shop_holiday_lookup (shop_id, is_active, start_date, end_date),
        CONSTRAINT fk_holiday_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
    ) ENGINE=InnoDB`,
    `CREATE TABLE shop_business_hours (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        shop_id BIGINT UNSIGNED NOT NULL,
        day_of_week VARCHAR(10) NOT NULL,
        opening_time TIME NULL,
        closing_time TIME NULL,
        is_closed BOOLEAN NOT NULL DEFAULT FALSE,
        UNIQUE KEY uq_shop_hours_day (shop_id, day_of_week),
        CONSTRAINT fk_hours_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
    ) ENGINE=InnoDB`,
    `CREATE TABLE products (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        shop_id BIGINT UNSIGNED NOT NULL,
        product_name VARCHAR(150) NOT NULL,
        product_image VARCHAR(255) NULL,
        unit VARCHAR(20) NOT NULL,
        price DECIMAL(10,2) NOT NULL,
        discount_price DECIMAL(10,2) NULL,
        stock_quantity INT UNSIGNED NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        verification_revision_number INT UNSIGNED NULL,
        verification_revision_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
        KEY idx_products_shop_status (shop_id, status),
        CONSTRAINT fk_product_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
    ) ENGINE=InnoDB`,
    `CREATE TABLE product_verifications (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        product_id BIGINT UNSIGNED NOT NULL,
        shop_id BIGINT UNSIGNED NOT NULL,
        shop_owner_id BIGINT UNSIGNED NOT NULL,
        verification_status VARCHAR(32) NOT NULL,
        revision_number INT UNSIGNED NOT NULL,
        revision_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        UNIQUE KEY uq_product_verification (product_id),
        CONSTRAINT fk_verification_product FOREIGN KEY (product_id) REFERENCES products(id)
    ) ENGINE=InnoDB`,
    `CREATE TABLE carts (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        customer_id BIGINT UNSIGNED NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_customer_cart (customer_id),
        CONSTRAINT fk_cart_customer FOREIGN KEY (customer_id) REFERENCES users(id)
    ) ENGINE=InnoDB`,
    `CREATE TABLE cart_items (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        cart_id BIGINT UNSIGNED NOT NULL,
        product_id BIGINT UNSIGNED NOT NULL,
        quantity INT UNSIGNED NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_cart_product (cart_id, product_id),
        KEY idx_cart_items_product (product_id),
        CONSTRAINT fk_cart_item_cart FOREIGN KEY (cart_id) REFERENCES carts(id),
        CONSTRAINT fk_cart_item_product FOREIGN KEY (product_id) REFERENCES products(id)
    ) ENGINE=InnoDB`,
    `CREATE TABLE shop_delivery_coverage (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        shop_id BIGINT UNSIGNED NOT NULL,
        coverage_mode ENUM('postal', 'radius', 'combined') NOT NULL,
        delivery_radius_meters INT UNSIGNED NULL,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_shop_delivery_coverage_shop (shop_id),
        KEY idx_shop_delivery_coverage_active_mode (is_active, coverage_mode, shop_id),
        CONSTRAINT fk_coverage_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
    ) ENGINE=InnoDB`,
    `CREATE TABLE shop_delivery_postal_codes (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        shop_id BIGINT UNSIGNED NOT NULL,
        postal_code VARCHAR(10) NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        UNIQUE KEY uq_shop_postal (shop_id, postal_code),
        KEY idx_postal_lookup (postal_code, is_active, shop_id),
        CONSTRAINT fk_postal_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
    ) ENGINE=InnoDB`,
    `CREATE TABLE orders (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        customer_id BIGINT UNSIGNED NOT NULL,
        order_number VARCHAR(50) NOT NULL UNIQUE,
        delivery_full_name VARCHAR(100) NOT NULL,
        delivery_phone VARCHAR(15) NOT NULL,
        delivery_address_line VARCHAR(255) NOT NULL,
        delivery_landmark VARCHAR(255) NULL,
        delivery_city VARCHAR(100) NOT NULL,
        delivery_state VARCHAR(100) NOT NULL,
        delivery_postal_code VARCHAR(10) NOT NULL,
        delivery_latitude DECIMAL(10,7) NULL,
        delivery_longitude DECIMAL(10,7) NULL,
        subtotal DECIMAL(10,2) NOT NULL,
        delivery_fee DECIMAL(10,2) NOT NULL,
        discount_amount DECIMAL(10,2) NOT NULL,
        total_amount DECIMAL(10,2) NOT NULL,
        payment_method VARCHAR(20) NOT NULL,
        payment_status VARCHAR(20) NOT NULL,
        order_status VARCHAR(20) NOT NULL,
        notes VARCHAR(1000) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_orders_customer_created (customer_id, created_at),
        CONSTRAINT fk_order_customer FOREIGN KEY (customer_id) REFERENCES users(id)
    ) ENGINE=InnoDB`,
    `CREATE TABLE shop_orders (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        order_id BIGINT UNSIGNED NOT NULL,
        shop_id BIGINT UNSIGNED NOT NULL,
        shop_order_number VARCHAR(50) NOT NULL UNIQUE,
        order_type VARCHAR(20) NOT NULL,
        scheduled_slot_id BIGINT UNSIGNED NULL,
        scheduled_delivery_at TIMESTAMP NULL,
        subtotal DECIMAL(10,2) NOT NULL,
        delivery_fee DECIMAL(10,2) NOT NULL,
        discount_amount DECIMAL(10,2) NOT NULL,
        total_amount DECIMAL(10,2) NOT NULL,
        order_status VARCHAR(30) NOT NULL,
        delivery_status VARCHAR(30) NOT NULL,
        delivery_boy_id BIGINT UNSIGNED NULL,
        notes VARCHAR(1000) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_shop_orders_order (order_id),
        KEY idx_shop_orders_assignment (order_status, delivery_status, delivery_boy_id),
        CONSTRAINT fk_shop_order_order FOREIGN KEY (order_id) REFERENCES orders(id),
        CONSTRAINT fk_shop_order_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
    ) ENGINE=InnoDB`,
    `CREATE TABLE shop_order_items (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        shop_order_id BIGINT UNSIGNED NOT NULL,
        product_id BIGINT UNSIGNED NOT NULL,
        product_name VARCHAR(150) NOT NULL,
        product_image VARCHAR(255) NULL,
        unit VARCHAR(20) NOT NULL,
        quantity INT UNSIGNED NOT NULL,
        unit_price DECIMAL(10,2) NOT NULL,
        discount_price DECIMAL(10,2) NULL,
        item_subtotal DECIMAL(10,2) NOT NULL,
        item_discount DECIMAL(10,2) NOT NULL,
        item_total DECIMAL(10,2) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_shop_order_items_order (shop_order_id),
        KEY idx_shop_order_items_product (product_id),
        CONSTRAINT fk_shop_order_item_order FOREIGN KEY (shop_order_id) REFERENCES shop_orders(id),
        CONSTRAINT fk_shop_order_item_product FOREIGN KEY (product_id) REFERENCES products(id)
    ) ENGINE=InnoDB`,
    `CREATE TABLE payments (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        order_id BIGINT UNSIGNED NOT NULL,
        customer_id BIGINT UNSIGNED NOT NULL,
        razorpay_order_id VARCHAR(100) NULL,
        razorpay_payment_id VARCHAR(100) NULL,
        razorpay_signature VARCHAR(255) NULL,
        amount DECIMAL(10,2) NOT NULL,
        currency VARCHAR(10) NOT NULL,
        payment_status VARCHAR(20) NOT NULL,
        payment_method VARCHAR(20) NOT NULL,
        failure_reason VARCHAR(255) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_payments_order (order_id, customer_id, payment_status),
        CONSTRAINT fk_payment_order FOREIGN KEY (order_id) REFERENCES orders(id)
    ) ENGINE=InnoDB`
];

const resetFixtures = async () => {
    await testPool.execute("SET FOREIGN_KEY_CHECKS = 0");
    for (const table of [
        "payments", "shop_order_items", "shop_orders", "orders",
        "cart_items", "carts", "product_verifications", "products",
        "shop_delivery_postal_codes", "shop_delivery_coverage",
        "shop_business_hours", "shop_holidays", "shops",
        "customer_addresses", "users"
    ]) {
        await testPool.execute(`TRUNCATE TABLE ${table}`);
    }
    await testPool.execute("SET FOREIGN_KEY_CHECKS = 1");
};

const insertCustomer = async (id = 47) => {
    await testPool.execute(
        `INSERT INTO users (id, full_name, email, phone, password, role, status, email_verified)
         VALUES (?, 'Customer', ?, ?, 'hash', 'customer', 'active', 1)`,
        [id, `customer${id}@example.test`, `987654321${id}`]
    );
};

const insertAddress = async ({
    id = 12,
    customerId = 47,
    postalCode = "411001",
    latitude = 18.5204,
    longitude = 73.8567
} = {}) => {
    await testPool.execute(
        `INSERT INTO customer_addresses (
            id, customer_id, full_name, phone, address_type, address_line,
            landmark, city, state, postal_code, latitude, longitude, is_default
         ) VALUES (?, ?, 'Customer', '9876543210', 'home', '1 Main Road',
                   NULL, 'Pune', 'Maharashtra', ?, ?, ?, 1)`,
        [id, customerId, postalCode, latitude, longitude]
    );
};

const insertShop = async ({
    id = 8,
    latitude = 18.5304,
    longitude = 73.8667,
    acceptingOrders = 1,
    status = "active",
    availabilityMode = "force_open"
} = {}) => {
    await testPool.execute(
        `INSERT INTO shops (
            id, shop_name, shop_owner_id, status, availability_mode,
            accepting_orders, preparation_time, timezone, latitude, longitude
         ) VALUES (?, 'Test Shop', NULL, ?, ?, ?, 20, 'Asia/Kolkata', ?, ?)`,
        [id, status, availabilityMode, acceptingOrders, latitude, longitude]
    );
};

const insertCoverage = async ({
    shopId = 8,
    mode = "postal",
    radius = null,
    active = 1,
    postalCodes = ["411001"]
} = {}) => {
    await testPool.execute(
        `INSERT INTO shop_delivery_coverage (
            shop_id, coverage_mode, delivery_radius_meters, is_active
         ) VALUES (?, ?, ?, ?)`,
        [shopId, mode, radius, active]
    );
    if (["postal", "combined"].includes(mode)) {
        for (const postalCode of postalCodes) {
            await testPool.execute(
                `INSERT INTO shop_delivery_postal_codes (
                    shop_id, postal_code, is_active
                 ) VALUES (?, ?, 1)`,
                [shopId, postalCode]
            );
        }
    }
};

const insertProduct = async ({
    id = 17,
    shopId = 8,
    stock = 5,
    status = "active",
    price = "50.00",
    revision = 1
} = {}) => {
    const hash = "a".repeat(64);
    await testPool.execute(
        `INSERT INTO products (
            id, shop_id, product_name, product_image, unit, price,
            discount_price, stock_quantity, status,
            verification_revision_number, verification_revision_hash
         ) VALUES (?, ?, 'Tea', NULL, 'pack', ?, NULL, ?, ?, ?, ?)`,
        [id, shopId, price, stock, status, revision, hash]
    );
    await testPool.execute(
        `INSERT INTO product_verifications (
            product_id, shop_id, shop_owner_id, verification_status,
            revision_number, revision_hash
         ) VALUES (?, ?, 1, 'ADMIN_APPROVED', ?, ?)`,
        [id, shopId, revision, hash]
    );
};

const insertCart = async ({ customerId = 47, productId = 17, quantity = 1 } = {}) => {
    const [cartResult] = await testPool.execute(
        `INSERT INTO carts (customer_id) VALUES (?)`,
        [customerId]
    );
    await testPool.execute(
        `INSERT INTO cart_items (cart_id, product_id, quantity)
         VALUES (?, ?, ?)`,
        [cartResult.insertId, productId, quantity]
    );
};

before(async () => {
    if (!isLocalHost(process.env.DB_HOST)) {
        throw new Error("Phase 7 refused: configured host is not local");
    }

    bootstrapConnection = await mysql.createConnection({
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        ssl: false,
        allowPublicKeyRetrieval: true
    });

    const [existing] = await bootstrapConnection.execute(
        "SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = ?",
        [TEST_DATABASE]
    );
    if (existing.length > 0) {
        throw new Error(
            "Phase 7 test database already exists; refusing to overwrite it"
        );
    }

    await bootstrapConnection.query(
        `CREATE DATABASE ${TEST_DATABASE} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`
    );
    await bootstrapConnection.query(
        `CREATE USER '${TEST_USER}'@'localhost' IDENTIFIED BY '${TEST_PASSWORD}'`
    );
    await bootstrapConnection.query(
        `CREATE USER '${TEST_USER}'@'127.0.0.1' IDENTIFIED BY '${TEST_PASSWORD}'`
    );
    await bootstrapConnection.query(
        `GRANT ALL PRIVILEGES ON ${TEST_DATABASE}.* TO '${TEST_USER}'@'localhost'`
    );
    await bootstrapConnection.query(
        `GRANT ALL PRIVILEGES ON ${TEST_DATABASE}.* TO '${TEST_USER}'@'127.0.0.1'`
    );
    await bootstrapConnection.query("FLUSH PRIVILEGES");

    testPool = mysql.createPool({
        host: "localhost",
        port: Number(process.env.DB_PORT),
        user: TEST_USER,
        password: TEST_PASSWORD,
        database: TEST_DATABASE,
        waitForConnections: true,
        connectionLimit: 12,
        queueLimit: 0
    });

    for (const statement of ddl) {
        await testPool.execute(statement);
    }

    originalExecute = appPool.execute;
    originalGetConnection = appPool.getConnection;
    appPool.execute = testPool.execute.bind(testPool);
    appPool.getConnection = testPool.getConnection.bind(testPool);
});

beforeEach(async () => {
    process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED = "true";
    await resetFixtures();
});

after(async () => {
    if (appPool && originalExecute) appPool.execute = originalExecute;
    if (appPool && originalGetConnection) appPool.getConnection = originalGetConnection;
    if (testPool) await testPool.end();
    if (bootstrapConnection) {
        await bootstrapConnection.query(
            `DROP DATABASE IF EXISTS ${TEST_DATABASE}`
        );
        await bootstrapConnection.query(
            `DROP USER IF EXISTS '${TEST_USER}'@'localhost'`
        );
        await bootstrapConnection.query(
            `DROP USER IF EXISTS '${TEST_USER}'@'127.0.0.1'`
        );
        await bootstrapConnection.query("FLUSH PRIVILEGES");
        await bootstrapConnection.end();
    }
});

test("isolated MySQL single-shop checkout commits order, stock, and cart atomically", async () => {
    await insertCustomer();
    await insertAddress();
    await insertShop();
    await insertCoverage();
    await insertProduct();
    await insertCart();

    const order = await createCustomerOrderService(47, {
        address_id: 12,
        payment_method: "cod"
    });

    const [[orderRow]] = await testPool.execute(
        "SELECT * FROM orders WHERE id = ?",
        [order.order_id]
    );
    assert.equal(orderRow.customer_id, 47);
    assert.equal(orderRow.total_amount, "50.00");
    const [[shopOrderCount]] = await testPool.execute(
        "SELECT COUNT(*) AS count FROM shop_orders WHERE order_id = ?",
        [order.order_id]
    );
    assert.equal(shopOrderCount.count, 1);
    const [[itemCount]] = await testPool.execute(
        "SELECT COUNT(*) AS count FROM shop_order_items soi JOIN shop_orders so ON so.id = soi.shop_order_id WHERE so.order_id = ?",
        [order.order_id]
    );
    assert.equal(itemCount.count, 1);
    const [[productRow]] = await testPool.execute(
        "SELECT stock_quantity FROM products WHERE id = 17"
    );
    assert.equal(productRow.stock_quantity, 4);
    const [[cartCount]] = await testPool.execute(
        "SELECT COUNT(*) AS count FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE c.customer_id = 47"
    );
    assert.equal(cartCount.count, 0);
});

test("isolated MySQL multi-shop checkout creates one parent and per-shop orders", async () => {
    await insertCustomer();
    await insertAddress();
    await insertShop({ id: 8 });
    await insertShop({ id: 9 });
    await insertCoverage({ shopId: 8 });
    await insertCoverage({ shopId: 9 });
    await insertProduct({ id: 17, shopId: 8, stock: 5, price: "50.00" });
    await insertProduct({ id: 18, shopId: 9, stock: 7, price: "30.00" });
    await insertCart({ productId: 17, quantity: 2 });
    await testPool.execute(
        "INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (1, 18, 3)"
    );

    const order = await createCustomerOrderService(47, {
        address_id: 12,
        payment_method: "cod"
    });

    const [[counts]] = await testPool.execute(
        `SELECT
            (SELECT COUNT(*) FROM shop_orders WHERE order_id = ?) AS shop_orders,
            (SELECT COUNT(*) FROM shop_order_items WHERE shop_order_id IN (
                SELECT id FROM shop_orders WHERE order_id = ?
            )) AS item_count`,
        [order.order_id, order.order_id]
    );
    assert.equal(counts.shop_orders, 2);
    assert.equal(counts.item_count, 2);
    const [[totals]] = await testPool.execute(
        "SELECT subtotal, total_amount FROM orders WHERE id = ?",
        [order.order_id]
    );
    assert.equal(totals.subtotal, "190.00");
    assert.equal(totals.total_amount, "190.00");
});

test("insufficient stock rolls back order writes and preserves cart", async () => {
    await insertCustomer();
    await insertAddress();
    await insertShop();
    await insertCoverage();
    await insertProduct({ stock: 1 });
    await insertCart({ quantity: 2 });

    await assert.rejects(
        createCustomerOrderService(47, { address_id: 12 }),
        /Insufficient stock/
    );

    const [[orderCount]] = await testPool.execute("SELECT COUNT(*) AS count FROM orders");
    const [[shopOrderCount]] = await testPool.execute("SELECT COUNT(*) AS count FROM shop_orders");
    const [[itemCount]] = await testPool.execute("SELECT COUNT(*) AS count FROM shop_order_items");
    const [[stock]] = await testPool.execute("SELECT stock_quantity FROM products WHERE id = 17");
    const [[cartCount]] = await testPool.execute("SELECT COUNT(*) AS count FROM cart_items");
    assert.equal(orderCount.count, 0);
    assert.equal(shopOrderCount.count, 0);
    assert.equal(itemCount.count, 0);
    assert.equal(stock.stock_quantity, 1);
    assert.equal(cartCount.count, 1);
});

test("concurrent checkout of limited stock permits at most one success", async () => {
    await insertCustomer(47);
    await insertCustomer(48);
    await insertAddress({ id: 12, customerId: 47 });
    await insertAddress({ id: 13, customerId: 48 });
    await insertShop();
    await insertCoverage();
    await insertProduct({ stock: 5 });
    await insertCart({ customerId: 47, quantity: 4 });

    const [customer48Cart] = await testPool.execute(
        "INSERT INTO carts (customer_id) VALUES (?)",
        [48]
    );
    await testPool.execute(
        "INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, 17, 4)",
        [customer48Cart.insertId]
    );

    const attempts = await Promise.allSettled([
        createCustomerOrderService(47, { address_id: 12 }),
        createCustomerOrderService(48, { address_id: 13 })
    ]);
    const successes = attempts.filter((attempt) => attempt.status === "fulfilled");
    const failures = attempts.filter((attempt) => attempt.status === "rejected");

    assert.equal(successes.length, 1);
    assert.equal(failures.length, 1);
    const [[stock]] = await testPool.execute("SELECT stock_quantity FROM products WHERE id = 17");
    assert.equal(stock.stock_quantity, 1);
});

test("two simultaneous checkout attempts consume the same cart only once", async () => {
    await insertCustomer();
    await insertAddress();
    await insertShop();
    await insertCoverage();
    await insertProduct({ stock: 5 });
    await insertCart({ quantity: 1 });

    const attempts = await Promise.allSettled([
        createCustomerOrderService(47, { address_id: 12 }),
        createCustomerOrderService(47, { address_id: 12 })
    ]);
    assert.equal(attempts.filter((attempt) => attempt.status === "fulfilled").length, 1);
    const [[orderCount]] = await testPool.execute("SELECT COUNT(*) AS count FROM orders");
    const [[cartCount]] = await testPool.execute("SELECT COUNT(*) AS count FROM cart_items");
    assert.equal(orderCount.count, 1);
    assert.equal(cartCount.count, 0);
});

test("postal, radius, combined, and inactive coverage are enforced by real MySQL distance and postal queries", async () => {
    await insertCustomer();
    await insertAddress();
    await insertShop();

    await insertCoverage({ mode: "postal", postalCodes: ["411001"] });
    await assert.doesNotReject(() =>
        lockAndValidateShopCoverage(
            testPool,
            { id: 8, latitude: 18.5304, longitude: 73.8667 },
            { postal_code: "411001" },
            { latitude: 18.5204, longitude: 73.8567 }
        )
    );

    await testPool.execute("UPDATE shop_delivery_postal_codes SET is_active = 0 WHERE shop_id = 8");
    await assert.rejects(
        lockAndValidateShopCoverage(
            testPool,
            { id: 8, latitude: 18.5304, longitude: 73.8667 },
            { postal_code: "411001" },
            { latitude: 18.5204, longitude: 73.8567 }
        ),
        /SHOP_NOT_SERVICEABLE/
    );

    await testPool.execute("DELETE FROM shop_delivery_postal_codes WHERE shop_id = 8");
    await testPool.execute("UPDATE shop_delivery_coverage SET coverage_mode = 'radius', delivery_radius_meters = 5000 WHERE shop_id = 8");
    await assert.doesNotReject(() =>
        lockAndValidateShopCoverage(
            testPool,
            { id: 8, latitude: 18.5304, longitude: 73.8667 },
            { postal_code: "411001" },
            { latitude: 18.5204, longitude: 73.8567 }
        )
    );

    await testPool.execute("UPDATE shop_delivery_coverage SET delivery_radius_meters = 1 WHERE shop_id = 8");
    await assert.rejects(
        lockAndValidateShopCoverage(
            testPool,
            { id: 8, latitude: 18.5304, longitude: 73.8667 },
            { postal_code: "411001" },
            { latitude: 18.5204, longitude: 73.8567 }
        ),
        /SHOP_NOT_SERVICEABLE/
    );

    await testPool.execute("UPDATE shop_delivery_coverage SET coverage_mode = 'combined', delivery_radius_meters = 5000, is_active = 1 WHERE shop_id = 8");
    await testPool.execute("INSERT INTO shop_delivery_postal_codes (shop_id, postal_code, is_active) VALUES (8, '411001', 1)");
    await assert.doesNotReject(() =>
        lockAndValidateShopCoverage(
            testPool,
            { id: 8, latitude: 18.5304, longitude: 73.8667 },
            { postal_code: "411001" },
            { latitude: 18.5204, longitude: 73.8567 }
        )
    );

    await testPool.execute("UPDATE shop_delivery_coverage SET is_active = 0 WHERE shop_id = 8");
    await assert.rejects(
        lockAndValidateShopCoverage(
            testPool,
            { id: 8, latitude: 18.5304, longitude: 73.8667 },
            { postal_code: "411001" },
            { latitude: 18.5204, longitude: 73.8567 }
        ),
        /SHOP_COVERAGE_INACTIVE/
    );
});

test("feature flag disabled preserves checkout while enabled address coverage is independently enforced", async () => {
    await insertCustomer();
    await insertAddress();
    await insertShop();
    await insertCoverage({ postalCodes: ["411001"] });
    await insertProduct();
    await insertCart();

    process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED = "false";
    await assert.doesNotReject(() =>
        createCustomerOrderService(47, { address_id: 12 })
    );

    await resetFixtures();
    await insertCustomer();
    await insertAddress();
    await insertShop();
    await insertProduct();
    await insertCart();

    process.env.QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED = "true";
    await assert.rejects(
        createCustomerOrderService(47, { address_id: 12 }),
        /not configured/
    );
});

test("cart add validates address ownership and coverage on real MySQL", async () => {
    await insertCustomer();
    await insertAddress();
    await insertShop();
    await insertCoverage({ postalCodes: ["411002"] });
    await insertProduct();

    await assert.rejects(
        addProductToCartService(47, 17, 1, 12),
        /cannot deliver/
    );
    await assert.rejects(
        addProductToCartService(47, 17, 1, 999),
        /address not found/i
    );
});

test("inactive product, stopped accepting shop, and revision mismatch roll back checkout", async () => {
    await insertCustomer();
    await insertAddress();
    await insertShop();
    await insertCoverage();
    await insertProduct();
    await insertCart();

    await testPool.execute("UPDATE products SET status = 'inactive' WHERE id = 17");
    await assert.rejects(
        createCustomerOrderService(47, { address_id: 12 }),
        /unavailable/
    );

    await resetFixtures();
    await insertCustomer();
    await insertAddress();
    await insertShop({ acceptingOrders: 0 });
    await insertCoverage();
    await insertProduct();
    await insertCart();
    await assert.rejects(
        createCustomerOrderService(47, { address_id: 12 }),
        /temporarily not accepting/
    );

    await resetFixtures();
    await insertCustomer();
    await insertAddress();
    await insertShop();
    await insertCoverage();
    await insertProduct();
    await insertCart();
    await testPool.execute(
        "UPDATE product_verifications SET revision_hash = REPEAT('b', 64) WHERE product_id = 17"
    );
    await assert.rejects(
        createCustomerOrderService(47, { address_id: 12 }),
        /not currently approved/
    );

    const [[orderCount]] = await testPool.execute("SELECT COUNT(*) AS count FROM orders");
    const [[stock]] = await testPool.execute("SELECT stock_quantity FROM products WHERE id = 17");
    const [[cartCount]] = await testPool.execute("SELECT COUNT(*) AS count FROM cart_items");
    assert.equal(orderCount.count, 0);
    assert.equal(stock.stock_quantity, 5);
    assert.equal(cartCount.count, 1);
});

test("coverage deactivation races checkout without deadlock or partial writes", async () => {
    await insertCustomer();
    await insertAddress();
    await insertShop();
    await insertCoverage();
    await insertProduct();
    await insertCart();

    const deactivate = async () => {
        const connection = await testPool.getConnection();
        try {
            await connection.beginTransaction();
            await connection.execute(
                "SELECT id FROM shops WHERE id = 8 FOR UPDATE"
            );
            await connection.execute(
                "UPDATE shop_delivery_coverage SET is_active = 0 WHERE shop_id = 8"
            );
            await connection.commit();
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    };

    const attempts = await Promise.allSettled([
        createCustomerOrderService(47, { address_id: 12 }),
        deactivate()
    ]);

    assert.equal(attempts.every((attempt) => attempt.status === "fulfilled" ||
        (attempt.status === "rejected" && /coverage/i.test(String(attempt.reason)))), true);

    const [[coverage]] = await testPool.execute(
        "SELECT is_active FROM shop_delivery_coverage WHERE shop_id = 8"
    );
    assert.equal(coverage.is_active, 0);

    const [[orderCount]] = await testPool.execute("SELECT COUNT(*) AS count FROM orders");
    const [[cartCount]] = await testPool.execute("SELECT COUNT(*) AS count FROM cart_items");
    assert.ok(orderCount.count <= 1);
    assert.ok(orderCount.count === 1 ? cartCount.count === 0 : cartCount.count === 1);
});

test("payment creation and generated shop orders reference real checkout records", async () => {
    await insertCustomer();
    await insertAddress();
    await insertShop();
    await insertCoverage();
    await insertProduct();
    await insertCart();

    const order = await createCustomerOrderService(47, {
        address_id: 12,
        payment_method: "online"
    });
    const payment = await createOrGetPendingPayment({
        orderId: order.order_id,
        customerId: 47,
        createRazorpayOrder: async ({ amount, currency }) =>
            ({ id: "rzp_phase7_test", amount, currency })
    });

    assert.equal(payment.orderId, order.order_id);
    assert.equal(payment.razorpayOrder.amount, 5000);

    await testPool.execute(
        "UPDATE shop_orders SET order_status = 'ready_for_pickup', delivery_status = 'pending' WHERE order_id = ?",
        [order.order_id]
    );
    const ready = await getOrdersReadyForAssignment();
    assert.equal(ready.length, 1);
    assert.equal(ready[0].shop_order_id, order.shop_orders[0].shop_order_id);
});

test("important checkout, coverage, and cart queries have query plans", async () => {
    await insertCustomer();
    await insertAddress();
    await insertShop();
    await insertCoverage();
    await insertProduct();
    await insertCart();

    const [productPlan] = await testPool.execute(
        "EXPLAIN SELECT id, shop_id, stock_quantity, status FROM products WHERE id = 17 FOR UPDATE"
    );
    const [cartPlan] = await testPool.execute(
        "EXPLAIN SELECT ci.product_id FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE c.customer_id = 47"
    );
    const [coveragePlan] = await testPool.execute(
        "EXPLAIN SELECT postal_code FROM shop_delivery_postal_codes WHERE shop_id = 8 AND is_active = 1"
    );

    assert.ok(productPlan.length > 0);
    assert.ok(cartPlan.length > 0);
    assert.ok(coveragePlan.length > 0);
});
