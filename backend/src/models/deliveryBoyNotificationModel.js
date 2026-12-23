import pool from "../config/database.js";

export const getDeliveryPartnerNotifications = async (
    deliveryBoyId,
    page,
    limit
) => {
    const [assignmentRows] = await pool.execute(
        `SELECT
            dah.id,
            dah.shop_order_id,
            dah.assignment_status,
            dah.failure_reason,
            dah.assigned_at,
            dah.completed_at,
            so.shop_order_number
         FROM delivery_assignment_history dah
         INNER JOIN shop_orders so
            ON so.id = dah.shop_order_id
         WHERE dah.delivery_boy_id = ?
         AND dah.assigned_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
         ORDER BY dah.updated_at DESC
         LIMIT 200`,
        [deliveryBoyId]
    );

    const [earningRows] = await pool.execute(
        `SELECT
            id,
            shop_order_id,
            total_amount,
            payment_status,
            paid_at,
            created_at
         FROM delivery_boy_earnings
         WHERE delivery_boy_id = ?
         AND (
            paid_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
            OR created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
         )
         ORDER BY COALESCE(paid_at, created_at) DESC
         LIMIT 100`,
        [deliveryBoyId]
    );

    const notifications = [];
    for (const row of assignmentRows) {
        if (row.assignment_status === "assigned") {
            notifications.push({
                id: `assignment-${row.id}`,
                type: "new_assignment",
                severity: "info",
                title: "New delivery assigned",
                message: row.shop_order_number || `Order #${row.shop_order_id}`,
                occurred_at: row.assigned_at,
                resource_id: row.shop_order_id
            });
        } else if (row.assignment_status === "rejected") {
            notifications.push({
                id: `assignment-${row.id}-cancelled`,
                type: "assignment_cancelled",
                severity: "warning",
                title: "Assignment released",
                message: row.shop_order_number || `Order #${row.shop_order_id}`,
                occurred_at: row.completed_at,
                resource_id: row.shop_order_id
            });
        } else if (
            row.assignment_status === "delivered" ||
            row.assignment_status === "failed"
        ) {
            notifications.push({
                id: `delivery-${row.id}-${row.assignment_status}`,
                type: `delivery_${row.assignment_status}`,
                severity: row.assignment_status === "failed" ? "warning" : "success",
                title: row.assignment_status === "delivered"
                    ? "Delivery completed"
                    : "Delivery failed",
                message: row.shop_order_number || `Order #${row.shop_order_id}`,
                occurred_at: row.completed_at,
                resource_id: row.shop_order_id
            });
        }
    }

    for (const row of earningRows) {
        notifications.push({
            id: `earning-${row.id}-${row.payment_status}`,
            type: row.payment_status === "paid" ? "payment_paid" : "earning_created",
            severity: row.payment_status === "paid" ? "success" : "info",
            title: row.payment_status === "paid" ? "Payment recorded" : "Earning recorded",
            message: `${row.total_amount} for ${row.shop_order_id}`,
            occurred_at: row.paid_at || row.created_at,
            resource_id: row.shop_order_id
        });
    }

    notifications.sort((a, b) => {
        const left = a.occurred_at ? new Date(a.occurred_at).getTime() : 0;
        const right = b.occurred_at ? new Date(b.occurred_at).getTime() : 0;
        return right - left;
    });

    const offset = (page - 1) * limit;
    const items = notifications.slice(offset, offset + limit);
    return {
        items,
        pagination: {
            page,
            limit,
            total: notifications.length,
            total_pages: Math.ceil(notifications.length / limit)
        }
    };
};
