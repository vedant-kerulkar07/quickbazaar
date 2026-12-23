
import pool from "../config/database.js";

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
