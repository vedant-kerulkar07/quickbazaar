
import pool from "../config/database.js";
import { createProductRevisionSnapshot } from "../utils/productRevision.js";
import { insertBackgroundJobOutboxEvent } from "./backgroundJobOutboxModel.js";

const shopOwnerAssignmentJoin = `
    LEFT JOIN (
        SELECT
            shop_owner_id,
            COUNT(*) AS assigned_shop_count
        FROM shops
        GROUP BY shop_owner_id
    ) assigned ON assigned.shop_owner_id = u.id
`;

const attachAssignedShops = async (owners) => {
    if (owners.length === 0) return owners;

    const ownerIds = owners.map((owner) => owner.user_id);
    const placeholders = ownerIds.map(() => "?").join(", ");
    const [shops] = await pool.execute(
        `SELECT
            shop_owner_id AS user_id,
            id AS shop_id,
            shop_name
         FROM shops
         WHERE shop_owner_id IN (${placeholders})
         ORDER BY created_at DESC`,
        ownerIds
    );
    const shopsByOwner = new Map();
    for (const shop of shops) {
        const ownerKey = String(shop.user_id);
        const assigned = shopsByOwner.get(ownerKey) || [];
        assigned.push({
            shop_id: shop.shop_id,
            shop_name: shop.shop_name
        });
        shopsByOwner.set(ownerKey, assigned);
    }

    return owners.map((owner) => ({
        ...owner,
        assigned_shop_count: Number(owner.assigned_shop_count || 0),
        assigned_shops: shopsByOwner.get(String(owner.user_id)) || []
    }));
};

// ======================================
// ADMIN DASHBOARD STATISTICS
// ======================================
export const getAdminDashboardStats = async () => {
    const [rows] = await pool.execute(`
        SELECT
            COUNT(*) AS total_users,
            SUM(role = 'customer') AS total_customers,
            SUM(role = 'shop_owner') AS total_shop_owners,
            SUM(role = 'delivery_boy') AS total_delivery_boys,
            SUM(role = 'admin') AS total_admins,
            SUM(status = 'active') AS active_users,
            SUM(status = 'inactive') AS inactive_users,
            SUM(status = 'blocked') AS blocked_users,
            SUM(email_verified = 1) AS verified_users
        FROM users
    `);

    const stats = rows[0];

    const [orderRows] = await pool.execute(`
        SELECT
            COUNT(*) AS total_orders,
            SUM(order_status = 'completed') AS completed_orders,
            SUM(order_status IN ('pending', 'confirmed', 'processing', 'ready_for_pickup')) AS pending_orders,
            SUM(order_status = 'cancelled') AS cancelled_orders,
            COALESCE(SUM(CASE WHEN order_status = 'completed' THEN total_amount ELSE 0 END), 0) AS total_sales,
            SUM(payment_status = 'paid') AS successful_payments
        FROM orders
    `);

    const [platformRows] = await pool.execute(`
        SELECT
            (SELECT COUNT(*) FROM shops) AS total_shops,
            (SELECT COUNT(*) FROM refunds) AS total_refunds,
            (SELECT COALESCE(SUM(refund_amount), 0) FROM refunds WHERE refund_status = 'processed') AS refund_total
    `);

    return {
        total_users: Number(stats.total_users || 0),
        total_customers: Number(stats.total_customers || 0),
        total_shop_owners: Number(stats.total_shop_owners || 0),
        total_delivery_boys: Number(stats.total_delivery_boys || 0),
        total_admins: Number(stats.total_admins || 0),
        active_users: Number(stats.active_users || 0),
        inactive_users: Number(stats.inactive_users || 0),
        blocked_users: Number(stats.blocked_users || 0),
        verified_users: Number(stats.verified_users || 0),
        total_orders: Number(orderRows[0].total_orders || 0),
        total_sales: Number(orderRows[0].total_sales || 0),
        completed_orders: Number(orderRows[0].completed_orders || 0),
        pending_orders: Number(orderRows[0].pending_orders || 0),
        cancelled_orders: Number(orderRows[0].cancelled_orders || 0),
        successful_payments: Number(orderRows[0].successful_payments || 0),
        total_shops: Number(platformRows[0].total_shops || 0),
        total_refunds: Number(platformRows[0].total_refunds || 0),
        refund_total: Number(platformRows[0].refund_total || 0)
    };
};

// ======================================
// GET ALL USERS WITH SEARCH AND FILTERS
// ======================================
export const getAllUsers = async ({
    search = "",
    role = "",
    status = "",
    page = 1,
    limit = 10
}) => {
    const offset = (page - 1) * limit;

    let query = `
        SELECT
            id AS user_id,
            full_name,
            email,
            phone,
            role,
            status,
            email_verified,
            created_at
        FROM users
        WHERE 1 = 1
    `;

    const values = [];

    if (search) {
        query += `
            AND (
                full_name LIKE ?
                OR email LIKE ?
                OR phone LIKE ?
            )
        `;

        const searchValue = `%${search}%`;
        values.push(searchValue, searchValue, searchValue);
    }

    if (role) {
        query += " AND role = ?";
        values.push(role);
    }

    if (status) {
        query += " AND status = ?";
        values.push(status);
    }

    query += " ORDER BY created_at DESC LIMIT ? OFFSET ?";

    values.push(Number(limit), Number(offset));

    const [users] = await pool.execute(query, values);

    return users;
};

// ======================================
// GET USER DETAILS BY ID
// ======================================
export const getUserById = async (userId) => {
    const [rows] = await pool.execute(
        `SELECT
            id AS user_id,
            full_name,
            email,
            phone,
            role,
            status,
            email_verified,
            created_at,
            updated_at
        FROM users
        WHERE id = ?`,
        [userId]
    );

    return rows[0] || null;
};

export const getAdminShopOwners = async ({
    search = "",
    status = "",
    verification = "",
    assignment = "",
    page = 1,
    limit = 10
}) => {
    let whereClause = "WHERE u.role = 'shop_owner'";
    const values = [];

    if (search) {
        whereClause += ` AND (
            u.full_name LIKE ?
            OR u.email LIKE ?
            OR u.phone LIKE ?
            OR CAST(u.id AS CHAR) = ?
        )`;
        const searchValue = `%${search}%`;
        values.push(searchValue, searchValue, searchValue, search);
    }
    if (status) {
        whereClause += " AND u.status = ?";
        values.push(status);
    }
    if (verification === "verified") {
        whereClause += " AND u.email_verified = 1";
    } else if (verification === "unverified") {
        whereClause += " AND u.email_verified = 0";
    }
    if (assignment === "assigned") {
        whereClause += " AND EXISTS (SELECT 1 FROM shops s WHERE s.shop_owner_id = u.id)";
    } else if (assignment === "unassigned") {
        whereClause += " AND NOT EXISTS (SELECT 1 FROM shops s WHERE s.shop_owner_id = u.id)";
    }

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total FROM users u ${whereClause}`,
        values
    );
    const [owners] = await pool.execute(
        `SELECT
            u.id AS user_id,
            u.full_name,
            u.email,
            u.phone,
            u.status,
            u.email_verified,
            u.created_at,
            COALESCE(assigned.assigned_shop_count, 0) AS assigned_shop_count
         FROM users u
         ${shopOwnerAssignmentJoin}
         ${whereClause}
         ORDER BY u.created_at DESC
         LIMIT ? OFFSET ?`,
        [...values, Number(limit), (Number(page) - 1) * Number(limit)]
    );

    return {
        owners: await attachAssignedShops(owners),
        total: Number(countRows[0]?.total || 0)
    };
};

export const getAdminShopOwnerById = async (shopOwnerId) => {
    const [rows] = await pool.execute(
        `SELECT
            u.id AS user_id,
            u.full_name,
            u.email,
            u.phone,
            u.status,
            u.email_verified,
            u.created_at,
            u.updated_at,
            COALESCE(assigned.assigned_shop_count, 0) AS assigned_shop_count
         FROM users u
         ${shopOwnerAssignmentJoin}
         WHERE u.id = ? AND u.role = 'shop_owner'
         LIMIT 1`,
        [shopOwnerId]
    );
    if (!rows[0]) return null;
    const [owner] = await attachAssignedShops(rows);
    return owner;
};

export const getEligibleAdminShopOwners = async ({
    search = "",
    page = 1,
    limit = 50
}) => {
    let whereClause = `
        WHERE u.role = 'shop_owner'
          AND u.status = 'active'
          AND u.email_verified = 1
    `;
    const values = [];
    if (search) {
        whereClause += ` AND (
            u.full_name LIKE ?
            OR u.email LIKE ?
            OR u.phone LIKE ?
        )`;
        const searchValue = `%${search}%`;
        values.push(searchValue, searchValue, searchValue);
    }

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total FROM users u ${whereClause}`,
        values
    );
    const [owners] = await pool.execute(
        `SELECT
            u.id AS user_id,
            u.full_name,
            u.email,
            u.phone,
            COALESCE(assigned.assigned_shop_count, 0) AS assigned_shop_count
         FROM users u
         ${shopOwnerAssignmentJoin}
         ${whereClause}
         ORDER BY u.full_name ASC
         LIMIT ? OFFSET ?`,
        [...values, Number(limit), (Number(page) - 1) * Number(limit)]
    );

    return {
        owners: await attachAssignedShops(owners),
        total: Number(countRows[0]?.total || 0)
    };
};

export const getUserByEmail = async (email, phone = "") => {
    const [rows] = await pool.execute(
        `SELECT id AS user_id, email, phone
         FROM users
         WHERE email = ? OR phone = ?
         LIMIT 1`,
        [email, phone]
    );
    return rows[0] || null;
};

// ======================================
// UPDATE USER STATUS
// ======================================
export const updateUserStatus = async (userId, status) => {
    const [result] = await pool.execute(
        "UPDATE users SET status = ? WHERE id = ?",
        [status, userId]
    );

    return result;
};

// ======================================
// CREATE SHOP OWNER ACCOUNT
// ======================================
export const createShopOwner = async (
    full_name,
    email,
    phone,
    password_hash,
    token_hash,
    expires_at
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [result] = await connection.execute(
            `INSERT INTO users
            (
                full_name,
                email,
                phone,
                password,
                role,
                status,
                email_verified
            )
            VALUES (?, ?, ?, ?, 'shop_owner', 'pending', 0)`,
            [full_name, email, phone, password_hash]
        );

        const userId = result.insertId;

        await connection.execute(
            `INSERT INTO email_verification_tokens (
                user_id,
                token_hash,
                expires_at
            ) VALUES (?, ?, ?)`,
            [userId, token_hash, expires_at]
        );

        await connection.commit();
        return userId;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const resendShopOwnerInvitation = async ({
    shopOwnerId,
    tokenHash,
    expiresAt
}) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();
        const [users] = await connection.execute(
            `SELECT id, full_name, email, status, email_verified
             FROM users
             WHERE id = ? AND role = 'shop_owner'
             FOR UPDATE`,
            [shopOwnerId]
        );
        if (users.length === 0) {
            throw new Error("SHOP_OWNER_NOT_FOUND");
        }
        const user = users[0];
        if (user.status !== "pending" || user.email_verified !== 0) {
            throw new Error("SHOP_OWNER_NOT_ELIGIBLE_FOR_RESEND");
        }

        const [latest] = await connection.execute(
            `SELECT created_at
             FROM email_verification_tokens
             WHERE user_id = ?
             ORDER BY created_at DESC
             LIMIT 1
             FOR UPDATE`,
            [shopOwnerId]
        );
        if (latest.length > 0 &&
            Date.now() - new Date(latest[0].created_at).getTime() < 60 * 1000) {
            throw new Error("INVITATION_RESEND_COOLDOWN");
        }

        await connection.execute(
            `UPDATE email_verification_tokens
             SET used_at = NOW()
             WHERE user_id = ? AND used_at IS NULL`,
            [shopOwnerId]
        );
        await connection.execute(
            `INSERT INTO email_verification_tokens (
                user_id, token_hash, expires_at
             ) VALUES (?, ?, ?)`,
            [shopOwnerId, tokenHash, expiresAt]
        );

        await connection.commit();
        return user;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

// ======================================
// ADMIN ORDER MANAGEMENT
// ======================================
export const getAdminOrders = async ({
    search = "",
    orderStatus = "",
    paymentStatus = "",
    dateFrom = "",
    dateTo = "",
    sort = "created_desc",
    page = 1,
    limit = 10
}) => {
    const offset = (Number(page) - 1) * Number(limit);
    let whereClause = " WHERE 1 = 1";
    const values = [];

    if (search) {
        whereClause += ` AND (
            o.order_number LIKE ? OR u.full_name LIKE ? OR u.email LIKE ?
            OR u.phone LIKE ? OR o.delivery_full_name LIKE ? OR o.delivery_phone LIKE ?
        )`;
        const term = `%${search}%`;
        values.push(term, term, term, term, term, term);
    }
    if (orderStatus) {
        whereClause += " AND o.order_status = ?";
        values.push(orderStatus);
    }
    if (paymentStatus) {
        whereClause += " AND o.payment_status = ?";
        values.push(paymentStatus);
    }
    if (dateFrom) {
        whereClause += " AND DATE(o.created_at) >= ?";
        values.push(dateFrom);
    }
    if (dateTo) {
        whereClause += " AND DATE(o.created_at) <= ?";
        values.push(dateTo);
    }

    const sortClause = {
        created_asc: "o.created_at ASC",
        amount_desc: "o.total_amount DESC",
        amount_asc: "o.total_amount ASC",
        created_desc: "o.created_at DESC"
    }[sort] || "o.created_at DESC";

    const [countRows] = await pool.execute(`
        SELECT COUNT(*) AS total
        FROM orders o
        INNER JOIN users u ON u.id = o.customer_id
        ${whereClause}
    `, values);

    const [rows] = await pool.execute(`
        SELECT
            o.id AS order_id,
            o.order_number,
            o.customer_id,
            u.full_name AS customer_name,
            u.email AS customer_email,
            u.phone AS customer_phone,
            o.total_amount,
            o.subtotal,
            o.delivery_fee,
            o.discount_amount,
            o.payment_method,
            o.payment_status,
            o.order_status,
            o.created_at,
            o.updated_at,
            (SELECT COUNT(*) FROM shop_orders so WHERE so.order_id = o.id) AS shop_order_count
        FROM orders o
        INNER JOIN users u ON u.id = o.customer_id
        ${whereClause}
        ORDER BY ${sortClause}
        LIMIT ? OFFSET ?
    `, [...values, Number(limit), offset]);

    const total = Number(countRows[0].total || 0);
    return {
        orders: rows,
        pagination: {
            total,
            page: Number(page),
            limit: Number(limit),
            totalPages: Math.ceil(total / Number(limit))
        }
    };
};

export const getAdminOrderById = async (orderId) => {
    const [orderRows] = await pool.execute(`
        SELECT
            o.*,
            u.full_name AS customer_name,
            u.email AS customer_email,
            u.phone AS customer_phone
        FROM orders o
        INNER JOIN users u ON u.id = o.customer_id
        WHERE o.id = ?
        LIMIT 1
    `, [orderId]);
    if (!orderRows.length) return null;

    const order = orderRows[0];
    order.id = order.order_id = Number(order.id);

    const [shopRows] = await pool.execute(`
        SELECT
            so.*,
            s.shop_name,
            s.phone AS shop_phone,
            s.email AS shop_email,
            s.address_line AS shop_address,
            s.city AS shop_city,
            s.state AS shop_state,
            s.postal_code AS shop_postal_code,
            db.full_name AS delivery_partner_name,
            db.phone AS delivery_partner_phone,
            db.email AS delivery_partner_email
        FROM shop_orders so
        INNER JOIN shops s ON s.id = so.shop_id
        LEFT JOIN users db ON db.id = so.delivery_boy_id
        WHERE so.order_id = ?
        ORDER BY so.id ASC
    `, [orderId]);

    for (const shopOrder of shopRows) {
        const [itemRows] = await pool.execute(`
            SELECT *
            FROM shop_order_items
            WHERE shop_order_id = ?
            ORDER BY id ASC
        `, [shopOrder.id]);
        shopOrder.items = itemRows;
    }
    order.shop_orders = shopRows;

    const [payments] = await pool.execute(`
        SELECT id AS payment_id, razorpay_order_id, razorpay_payment_id,
               amount, currency, payment_status, payment_method,
               failure_reason, created_at, updated_at
        FROM payments
        WHERE order_id = ?
        ORDER BY id DESC
    `, [orderId]);
    order.payments = payments;

    const [refunds] = await pool.execute(`
        SELECT id AS refund_id, payment_id, razorpay_refund_id,
               refund_amount, refund_status, reason, failure_reason,
               razorpay_request_started_at, created_at, updated_at
        FROM refunds
        WHERE order_id = ?
        ORDER BY id DESC
    `, [orderId]);
    order.refunds = refunds;

    order.status_history = [{
        status: order.order_status,
        created_at: order.created_at,
        updated_at: order.updated_at
    }];
    return order;
};

export const cancelAdminOrder = async (orderId, reason, adminId) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [orderRows] = await connection.execute(
            `SELECT id, customer_id, payment_method, payment_status, order_status, total_amount
             FROM orders WHERE id = ? LIMIT 1 FOR UPDATE`,
            [orderId]
        );
        if (!orderRows.length) {
            const error = new Error("Order not found");
            error.statusCode = 404;
            throw error;
        }
        const order = orderRows[0];
        if (["cancelled", "completed"].includes(order.order_status)) {
            const error = new Error("Order cannot be cancelled");
            error.statusCode = 400;
            throw error;
        }

        const [shopOrders] = await connection.execute(
            `SELECT id, order_status, delivery_status
             FROM shop_orders WHERE order_id = ? FOR UPDATE`,
            [orderId]
        );
        for (const shopOrder of shopOrders) {
            if (!["pending", "confirmed", "processing", "ready_for_pickup"].includes(shopOrder.order_status)
                || ["picked_up", "in_transit", "delivered"].includes(shopOrder.delivery_status)) {
                const error = new Error("Order cancellation is not allowed at this lifecycle stage");
                error.statusCode = 400;
                throw error;
            }
        }

        let refundId = null;
        if (order.payment_method === "online" && order.payment_status === "paid") {
            const [payments] = await connection.execute(
                `SELECT id, razorpay_payment_id, amount, currency
                 FROM payments WHERE order_id = ? AND payment_status = 'paid' LIMIT 1 FOR UPDATE`,
                [orderId]
            );
            if (!payments.length || !payments[0].razorpay_payment_id) {
                const error = new Error("Paid payment record could not be found");
                error.statusCode = 400;
                throw error;
            }
            const [existing] = await connection.execute(
                `SELECT id FROM refunds WHERE order_id = ? LIMIT 1`,
                [orderId]
            );
            if (existing.length) {
                const error = new Error("A refund already exists for this order");
                error.statusCode = 409;
                throw error;
            }
            const [refundResult] = await connection.execute(
                `INSERT INTO refunds (order_id, payment_id, customer_id, refund_amount, reason, refund_status)
                 VALUES (?, ?, ?, ?, ?, 'pending')`,
                [orderId, payments[0].id, order.customer_id, payments[0].amount, reason || null]
            );
            refundId = refundResult.insertId;
        }

        for (const shopOrder of shopOrders) {
            const [items] = await connection.execute(
                `SELECT product_id, quantity FROM shop_order_items WHERE shop_order_id = ? FOR UPDATE`,
                [shopOrder.id]
            );
            for (const item of items) {
                await connection.execute(
                    `UPDATE products SET stock_quantity = stock_quantity + ?,
                     status = CASE WHEN status = 'out_of_stock' THEN 'active' ELSE status END
                     WHERE id = ?`,
                    [item.quantity, item.product_id]
                );
            }
            await connection.execute(
                `UPDATE shop_orders SET order_status = 'cancelled' WHERE id = ?`,
                [shopOrder.id]
            );
        }
        await connection.execute(
            `UPDATE orders SET order_status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
            [orderId]
        );
        await connection.commit();
        return { orderId: Number(orderId), refundId, cancelledBy: Number(adminId) };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

// ======================================
// ADMIN REPORTS
// ======================================
export const getAdminReports = async ({ dateFrom = "", dateTo = "" }) => {
    let dateFilter = "";
    const values = [];
    if (dateFrom) {
        dateFilter += " AND DATE(created_at) >= ?";
        values.push(dateFrom);
    }
    if (dateTo) {
        dateFilter += " AND DATE(created_at) <= ?";
        values.push(dateTo);
    }

    const [summaryRows] = await pool.execute(`
        SELECT
            COUNT(*) AS total_orders,
            COALESCE(SUM(CASE WHEN order_status = 'completed' THEN total_amount ELSE 0 END), 0) AS total_sales,
            SUM(order_status = 'completed') AS completed_orders,
            SUM(order_status IN ('pending', 'confirmed', 'processing', 'ready_for_pickup')) AS pending_orders,
            SUM(order_status = 'cancelled') AS cancelled_orders,
            SUM(payment_status = 'paid') AS successful_payments
        FROM orders
        WHERE 1 = 1 ${dateFilter}
    `, values);

    const [refundRows] = await pool.execute(`
        SELECT COALESCE(SUM(refund_amount), 0) AS refund_total,
               COUNT(*) AS refund_count
        FROM refunds
        WHERE 1 = 1
        ${dateFrom ? "AND DATE(created_at) >= ?" : ""}
        ${dateTo ? "AND DATE(created_at) <= ?" : ""}
    `, [
        ...(dateFrom ? [dateFrom] : []),
        ...(dateTo ? [dateTo] : [])
    ]);

    const [dailyRows] = await pool.execute(`
        SELECT DATE(created_at) AS period,
               COUNT(*) AS orders,
               COALESCE(SUM(CASE WHEN order_status = 'completed' THEN total_amount ELSE 0 END), 0) AS revenue
        FROM orders
        WHERE 1 = 1 ${dateFilter}
        GROUP BY DATE(created_at)
        ORDER BY period ASC
    `, values);

    const [statusRows] = await pool.execute(`
        SELECT order_status AS status, COUNT(*) AS count
        FROM orders WHERE 1 = 1 ${dateFilter}
        GROUP BY order_status
    `, values);

    const [paymentRows] = await pool.execute(`
        SELECT payment_status AS status, COUNT(*) AS count
        FROM orders WHERE 1 = 1 ${dateFilter}
        GROUP BY payment_status
    `, values);

    const [shopRows] = await pool.execute(`
        SELECT s.id AS shop_id, s.shop_name,
               COUNT(DISTINCT so.id) AS orders,
               COALESCE(SUM(CASE WHEN so.order_status = 'completed' THEN so.total_amount ELSE 0 END), 0) AS revenue
        FROM shops s
        LEFT JOIN shop_orders so ON so.shop_id = s.id
        LEFT JOIN orders o ON o.id = so.order_id
        WHERE 1 = 1
        ${dateFrom ? "AND DATE(o.created_at) >= ?" : ""}
        ${dateTo ? "AND DATE(o.created_at) <= ?" : ""}
        GROUP BY s.id, s.shop_name
        ORDER BY revenue DESC
        LIMIT 10
    `, [
        ...(dateFrom ? [dateFrom] : []),
        ...(dateTo ? [dateTo] : [])
    ]);

    const [productRows] = await pool.execute(`
        SELECT soi.product_id, soi.product_name,
               SUM(soi.quantity) AS quantity,
               SUM(soi.item_total) AS revenue
        FROM shop_order_items soi
        INNER JOIN shop_orders so ON so.id = soi.shop_order_id
        INNER JOIN orders o ON o.id = so.order_id
        WHERE 1 = 1
        ${dateFrom ? "AND DATE(o.created_at) >= ?" : ""}
        ${dateTo ? "AND DATE(o.created_at) <= ?" : ""}
        GROUP BY soi.product_id, soi.product_name
        ORDER BY revenue DESC
        LIMIT 10
    `, [
        ...(dateFrom ? [dateFrom] : []),
        ...(dateTo ? [dateTo] : [])
    ]);

    return {
        summary: {
            ...summaryRows[0],
            total_orders: Number(summaryRows[0].total_orders || 0),
            total_sales: Number(summaryRows[0].total_sales || 0),
            completed_orders: Number(summaryRows[0].completed_orders || 0),
            pending_orders: Number(summaryRows[0].pending_orders || 0),
            cancelled_orders: Number(summaryRows[0].cancelled_orders || 0),
            successful_payments: Number(summaryRows[0].successful_payments || 0),
            refund_total: Number(refundRows[0].refund_total || 0),
            refund_count: Number(refundRows[0].refund_count || 0)
        },
        dailySales: dailyRows,
        orderStatusDistribution: statusRows,
        paymentStatusDistribution: paymentRows,
        shopPerformance: shopRows,
        productPerformance: productRows
    };
};

const decodeAdminVerificationJson = (value) => {
    if (value === null || value === undefined || typeof value !== "string") {
        return value ?? null;
    }
    return JSON.parse(value);
};

const mapAdminVerificationJson = (record) => ({
    ...record,
    price: record.price === null || record.price === undefined
        ? record.price
        : Number(record.price),
    discount_price: record.discount_price === null || record.discount_price === undefined
        ? null
        : Number(record.discount_price),
    stock_quantity: record.stock_quantity === null || record.stock_quantity === undefined
        ? record.stock_quantity
        : Number(record.stock_quantity),
    ai_score: record.ai_score === null || record.ai_score === undefined
        ? null
        : Number(record.ai_score),
    is_current_revision: Boolean(record.is_current_revision),
    ai_result_json: decodeAdminVerificationJson(record.ai_result_json),
    reasons_json: decodeAdminVerificationJson(record.reasons_json),
    warnings_json: decodeAdminVerificationJson(record.warnings_json),
    suggestions_json: decodeAdminVerificationJson(record.suggestions_json)
});

export const getAdminProductVerificationQueue = async ({
    queue,
    status = "",
    search = "",
    page = 1,
    limit = 20
}) => {
    const conditions = [];
    const values = [];

    if (queue === "review") {
        conditions.push("pv.verification_status = 'NEEDS_ADMIN_REVIEW'");
    } else if (queue === "failed") {
        conditions.push("pv.verification_status = 'AI_FAILED'");
    } else {
        conditions.push(
            "pv.verification_status IN ('AUTO_APPROVED', 'ADMIN_APPROVED', 'ADMIN_REJECTED', 'CORRECTION_REQUESTED')"
        );
        if (status) {
            conditions.push("pv.verification_status = ?");
            values.push(status);
        }
    }

    if (search) {
        conditions.push(`(
            p.product_name LIKE ?
            OR s.shop_name LIKE ?
            OR owner.full_name LIKE ?
            OR owner.email LIKE ?
            OR c.category_name LIKE ?
        )`);
        const searchTerm = `%${search}%`;
        values.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
    }

    const whereClause = `WHERE ${conditions.join(" AND ")}`;
    const joins = `
        FROM product_verifications pv
        INNER JOIN products p ON p.id = pv.product_id
        INNER JOIN shops s ON s.id = p.shop_id
        INNER JOIN users owner ON owner.id = s.shop_owner_id
        INNER JOIN categories c ON c.id = p.category_id
    `;

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total
         ${joins}
         ${whereClause}`,
        values
    );
    const [rows] = await pool.execute(
        `SELECT
            p.id AS product_id,
            p.product_name,
            p.product_image,
            p.category_id,
            c.category_name,
            p.price,
            p.discount_price,
            p.unit,
            p.stock_quantity,
            p.status AS product_status,
            p.verification_revision_number AS product_revision_number,
            p.shop_id,
            s.shop_name,
            s.slug AS shop_slug,
            owner.id AS shop_owner_id,
            owner.full_name AS shop_owner_name,
            owner.email AS shop_owner_email,
            pv.id AS verification_id,
            pv.verification_status,
            pv.revision_number,
            pv.ai_score,
            pv.model_name,
            pv.reasons_json,
            pv.warnings_json,
            pv.suggestions_json,
            pv.admin_decision,
            pv.updated_at,
            CASE
                WHEN p.verification_revision_number = pv.revision_number
                 AND p.verification_revision_hash = pv.revision_hash
                THEN TRUE
                ELSE FALSE
            END AS is_current_revision
         ${joins}
         ${whereClause}
         ORDER BY pv.updated_at DESC, p.id DESC
         LIMIT ? OFFSET ?`,
        [...values, Number(limit), (Number(page) - 1) * Number(limit)]
    );

    return {
        items: rows.map(mapAdminVerificationJson),
        pagination: {
            total: Number(countRows[0]?.total || 0),
            page: Number(page),
            limit: Number(limit),
            totalPages: Math.ceil(Number(countRows[0]?.total || 0) / Number(limit))
        }
    };
};

export const getAdminProductVerificationDetails = async (productId) => {
    const [rows] = await pool.execute(
        `SELECT
            p.id AS product_id,
            p.product_name,
            p.slug AS product_slug,
            p.description,
            p.category_id,
            c.category_name,
            p.price,
            p.discount_price,
            p.unit,
            p.stock_quantity,
            p.product_image,
            p.status AS product_status,
            p.verification_revision_number AS product_revision_number,
            p.verification_revision_hash AS product_revision_hash,
            p.created_at AS product_created_at,
            p.updated_at AS product_updated_at,
            p.shop_id,
            s.shop_name,
            s.slug AS shop_slug,
            owner.id AS shop_owner_id,
            owner.full_name AS shop_owner_name,
            owner.email AS shop_owner_email,
            owner.phone AS shop_owner_phone,
            pv.id AS verification_id,
            pv.verification_status,
            pv.revision_number,
            pv.revision_hash,
            pv.ai_score,
            pv.model_name,
            pv.attempt_count,
            pv.mandatory_checks_passed,
            pv.ai_result_json,
            pv.reasons_json,
            pv.warnings_json,
            pv.suggestions_json,
            pv.admin_decision,
            pv.admin_id,
            pv.admin_note,
            pv.decided_at,
            pv.last_error_code,
            pv.submitted_at,
            pv.updated_at AS verification_updated_at,
            CASE
                WHEN p.verification_revision_number = pv.revision_number
                 AND p.verification_revision_hash = pv.revision_hash
                THEN TRUE
                ELSE FALSE
            END AS is_current_revision
         FROM product_verifications pv
         INNER JOIN products p ON p.id = pv.product_id
         INNER JOIN shops s ON s.id = p.shop_id
         INNER JOIN users owner ON owner.id = s.shop_owner_id
         INNER JOIN categories c ON c.id = p.category_id
         WHERE p.id = ?
         LIMIT 1`,
        [productId]
    );

    if (!rows.length) return null;

    const [historyRows] = await pool.execute(
        `SELECT
            id,
            revision_number,
            revision_hash,
            event_type,
            event_status,
            attempt_number,
            ai_score,
            model_name,
            original_snapshot_json,
            ai_result_json,
            reasons_json,
            warnings_json,
            suggestions_json,
            admin_id,
            admin_decision,
            admin_note,
            error_code,
            created_at,
            decided_at
         FROM product_verification_history
         WHERE product_id = ?
         ORDER BY id ASC`,
        [productId]
    );

    return {
        ...mapAdminVerificationJson(rows[0]),
        history: historyRows.map((entry) => ({
            ...entry,
            ai_score: entry.ai_score === null || entry.ai_score === undefined
                ? null
                : Number(entry.ai_score),
            original_snapshot_json: decodeAdminVerificationJson(entry.original_snapshot_json),
            ai_result_json: decodeAdminVerificationJson(entry.ai_result_json),
            reasons_json: decodeAdminVerificationJson(entry.reasons_json),
            warnings_json: decodeAdminVerificationJson(entry.warnings_json),
            suggestions_json: decodeAdminVerificationJson(entry.suggestions_json)
        }))
    };
};

const getLockedAdminProductVerification = async (connection, productId) => {
    const [productRows] = await connection.execute(
        `SELECT p.*
         FROM products p
         WHERE p.id = ?
         FOR UPDATE`,
        [productId]
    );
    if (!productRows.length) {
        throw new Error("PRODUCT_VERIFICATION_NOT_FOUND");
    }

    const [verificationRows] = await connection.execute(
        `SELECT *
         FROM product_verifications
         WHERE product_id = ?
         FOR UPDATE`,
        [productId]
    );
    if (!verificationRows.length) {
        throw new Error("PRODUCT_VERIFICATION_NOT_FOUND");
    }

    return {
        product: productRows[0],
        verification: verificationRows[0]
    };
};

const ensureCurrentAdminProductRevision = (product, verification) => {
    if (
        Number(product.verification_revision_number) !== Number(verification.revision_number) ||
        product.verification_revision_hash !== verification.revision_hash
    ) {
        throw new Error("STALE_PRODUCT_REVISION");
    }
};

const encodeAdminVerificationJson = (value) => {
    if (value === null || value === undefined) return null;
    return typeof value === "string" ? value : JSON.stringify(value);
};

const insertAdminVerificationHistory = async (
    connection,
    product,
    verification,
    {
        eventType,
        eventStatus,
        adminId,
        decision,
        note
    }
) => {
    await connection.execute(
        `INSERT INTO product_verification_history (
            product_id,
            verification_id,
            revision_number,
            revision_hash,
            event_type,
            event_status,
            attempt_number,
            ai_score,
            model_name,
            original_snapshot_json,
            ai_result_json,
            reasons_json,
            warnings_json,
            suggestions_json,
            admin_id,
            admin_decision,
            admin_note,
            error_code,
            error_message,
            decided_at
         ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
        [
            product.id,
            verification.id,
            verification.revision_number,
            verification.revision_hash,
            eventType,
            eventStatus,
            verification.ai_score,
            verification.model_name,
            JSON.stringify(createProductRevisionSnapshot(product)),
            encodeAdminVerificationJson(verification.ai_result_json),
            encodeAdminVerificationJson(verification.reasons_json),
            encodeAdminVerificationJson(verification.warnings_json),
            encodeAdminVerificationJson(verification.suggestions_json),
            adminId,
            decision,
            note,
            verification.last_error_code,
            verification.last_error_message
        ]
    );
};

export const decideAdminProductVerification = async ({
    productId,
    adminId,
    decision,
    status,
    note
}) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const { product, verification } =
            await getLockedAdminProductVerification(connection, productId);
        ensureCurrentAdminProductRevision(product, verification);

        if (verification.verification_status !== "NEEDS_ADMIN_REVIEW") {
            throw new Error("INVALID_VERIFICATION_STATE");
        }

        const [result] = await connection.execute(
            `UPDATE product_verifications
             SET verification_status = ?,
                 admin_decision = ?,
                 admin_id = ?,
                 admin_note = ?,
                 decided_at = CURRENT_TIMESTAMP,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = ?
               AND verification_status = 'NEEDS_ADMIN_REVIEW'
               AND revision_number = ?
               AND revision_hash = ?`,
            [
                status,
                decision,
                adminId,
                note,
                verification.id,
                verification.revision_number,
                verification.revision_hash
            ]
        );
        if (result.affectedRows !== 1) {
            throw new Error("ADMIN_DECISION_CONFLICT");
        }

        await insertAdminVerificationHistory(
            connection,
            product,
            verification,
            {
                eventType: "ADMIN_DECISION",
                eventStatus: status,
                adminId,
                decision,
                note
            }
        );

        await connection.commit();
        return {
            product_id: Number(productId),
            verification_status: status,
            admin_decision: decision,
            admin_id: adminId,
            admin_note: note
        };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const retryAdminProductVerification = async ({
    productId,
    adminId,
    note
}) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [productRows] = await connection.execute(
            `SELECT p.*
             FROM products p
             WHERE p.id = ?
             FOR UPDATE`,
            [productId]
        );
        if (!productRows.length) {
            throw new Error("PRODUCT_VERIFICATION_NOT_FOUND");
        }
        const product = productRows[0];

        const [jobRows] = await connection.execute(
            `SELECT *
             FROM product_verification_jobs
             WHERE product_id = ?
             FOR UPDATE`,
            [productId]
        );
        const job = jobRows[0] || null;

        const [verificationRows] = await connection.execute(
            `SELECT *
             FROM product_verifications
             WHERE product_id = ?
             FOR UPDATE`,
            [productId]
        );
        if (!verificationRows.length) {
            throw new Error("PRODUCT_VERIFICATION_NOT_FOUND");
        }
        const verification = verificationRows[0];
        ensureCurrentAdminProductRevision(product, verification);

        if (verification.verification_status !== "AI_FAILED") {
            throw new Error("RETRY_NOT_ALLOWED");
        }
        if (
            job &&
            ["pending", "processing", "retrying"].includes(job.job_status)
        ) {
            throw new Error("ACTIVE_VERIFICATION_JOB");
        }
        if (
            job &&
            (
                Number(job.revision_number) !== Number(verification.revision_number) ||
                job.revision_hash !== verification.revision_hash
            )
        ) {
            throw new Error("STALE_PRODUCT_REVISION");
        }

        if (job) {
            await connection.execute(
                `UPDATE product_verification_jobs
                 SET verification_id = ?,
                     revision_number = ?,
                     revision_hash = ?,
                     job_status = 'pending',
                     attempt_count = 0,
                     next_attempt_at = CURRENT_TIMESTAMP,
                     locked_by = NULL,
                     lock_token = NULL,
                     locked_at = NULL,
                     lease_until = NULL,
                     last_error_code = NULL,
                     last_error_message = NULL,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?`,
                [
                    verification.id,
                    verification.revision_number,
                    verification.revision_hash,
                    job.id
                ]
            );
        } else {
            await connection.execute(
                `INSERT INTO product_verification_jobs (
                    product_id,
                    verification_id,
                    revision_number,
                    revision_hash,
                    job_status,
                    priority,
                    attempt_count,
                    next_attempt_at
                 ) VALUES (?, ?, ?, ?, 'pending', 100, 0, CURRENT_TIMESTAMP)`,
                [
                    productId,
                    verification.id,
                    verification.revision_number,
                    verification.revision_hash
                ]
            );
        }

        await insertAdminVerificationHistory(
            connection,
            product,
            verification,
            {
                eventType: "ADMIN_RETRY",
                eventStatus: "PENDING_AI",
                adminId,
                decision: "RETRY",
                note
            }
        );

        const [result] = await connection.execute(
            `UPDATE product_verifications
             SET verification_status = 'PENDING_AI',
                 ai_score = NULL,
                 model_name = NULL,
                 attempt_count = 0,
                 mandatory_checks_passed = FALSE,
                 ai_result_json = NULL,
                 reasons_json = NULL,
                 warnings_json = NULL,
                 suggestions_json = NULL,
                 admin_decision = NULL,
                 admin_id = NULL,
                 admin_note = NULL,
                 decided_at = NULL,
                 last_error_code = NULL,
                 last_error_message = NULL,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = ?
               AND verification_status = 'AI_FAILED'
               AND revision_number = ?
               AND revision_hash = ?`,
            [
                verification.id,
                verification.revision_number,
                verification.revision_hash
            ]
        );
        if (result.affectedRows !== 1) {
            throw new Error("ADMIN_DECISION_CONFLICT");
        }

        await insertBackgroundJobOutboxEvent(connection, {
            eventType: "product_verification",
            aggregateId: productId,
            aggregateVersion: verification.revision_number
        });

        await connection.commit();
        return {
            product_id: Number(productId),
            verification_status: "PENDING_AI",
            job_status: "pending",
            revision_number: Number(verification.revision_number)
        };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};
