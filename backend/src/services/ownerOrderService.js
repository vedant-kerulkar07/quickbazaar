import {
    getOwnerOrders,
    getOwnerOrderDetails,
    updateOwnerOrderStatus
} from "../models/ownerOrderModel.js";

// ======================================
// CONSTANTS
// ======================================
const allowedOrderStatuses = [
    "pending",
    "confirmed",
    "processing",
    "ready_for_pickup",
    "out_for_delivery",
    "completed",
    "cancelled"
];

// ======================================
// VALIDATE POSITIVE INTEGER
// ======================================
const isPositiveInteger = (value) => {
    const number = Number(value);

    return Number.isSafeInteger(number) && number > 0;
};

// ======================================
// VALIDATE ID
// ======================================
const validateId = (value, message) => {
    const id = Number(value);

    if (!Number.isSafeInteger(id) || id <= 0) {
        throw new Error(message);
    }

    return id;
};

// ======================================
// GET OWNER ORDERS
// ======================================
export const getOwnerOrdersService = async (
    ownerId,
    query = {}
) => {
    ownerId = validateId(ownerId, "Invalid owner ID");

    const page = query.page === undefined
        ? 1
        : validateId(query.page, "Invalid page number");

    const limit = query.limit === undefined
        ? 10
        : validateId(query.limit, "Invalid limit");

    if (limit > 100) {
        throw new Error("Limit cannot exceed 100");
    }

    const shopId = query.shopId
        ? validateId(query.shopId, "Invalid shop ID")
        : null;

    const status = query.status || "";

    if (
        status &&
        !allowedOrderStatuses.includes(status)
    ) {
        throw new Error("Invalid order status");
    }

    return await getOwnerOrders(ownerId, {
        shopId,
        status,
        page,
        limit
    });
};

// ======================================
// GET OWNER ORDER DETAILS
// ======================================
export const getOwnerOrderDetailsService = async (
    ownerId,
    shopOrderId
) => {
    ownerId = validateId(ownerId, "Invalid owner ID");

    shopOrderId = validateId(
        shopOrderId,
        "Invalid order ID"
    );

    const order = await getOwnerOrderDetails(
        ownerId,
        shopOrderId
    );

    if (!order) {
        throw new Error("Order not found");
    }

    return order;
};

// ======================================
// UPDATE OWNER ORDER STATUS
// ======================================
export const updateOwnerOrderStatusService = async (
    ownerId,
    shopOrderId,
    status
) => {
    ownerId = validateId(ownerId, "Invalid owner ID");

    shopOrderId = validateId(
        shopOrderId,
        "Invalid order ID"
    );

    if (!allowedOrderStatuses.includes(status)) {
        throw new Error("Invalid order status");
    }

    const order = await getOwnerOrderDetails(
        ownerId,
        shopOrderId
    );

    if (!order) {
        throw new Error("Order not found");
    }

    const currentStatus = order.order_status;

    // Prevent updates to final orders.
    if (
        currentStatus === "completed" ||
        currentStatus === "cancelled"
    ) {
        throw new Error(
            "Completed or cancelled orders cannot be updated"
        );
    }

    // Allowed owner status transitions.
    const allowedTransitions = {
        pending: ["confirmed", "cancelled"],
        confirmed: ["processing", "cancelled"],
        processing: ["ready_for_pickup", "cancelled"],
        ready_for_pickup: []
    };

    if (
        !allowedTransitions[currentStatus]?.includes(status)
    ) {
        throw new Error(
            `Cannot change order status from ${currentStatus} to ${status}`
        );
    }

    // Prevent cancellation after delivery has started.
    if (
        status === "cancelled" &&
        [
            "picked_up",
            "in_transit",
            "delivered"
        ].includes(order.delivery_status)
    ) {
        throw new Error(
            "Order cannot be cancelled after delivery has started"
        );
    }

    try {
        await updateOwnerOrderStatus(
            ownerId,
            shopOrderId,
            status
        );

        return {
            shop_order_id: shopOrderId,
            previous_status: currentStatus,
            current_status: status,
            stock_restored: status === "cancelled"
        };

    } catch (error) {
        if (error.message === "ORDER_NOT_FOUND") {
            throw new Error("Order not found");
        }

        if (error.message === "ORDER_ALREADY_FINAL") {
            throw new Error(
                "Completed or cancelled orders cannot be updated"
            );
        }

        if (error.message === "DELIVERY_ALREADY_STARTED") {
            throw new Error(
                "Order cannot be cancelled after delivery has started"
            );
        }

        throw new Error(
            "Unable to update order status. Please try again."
        );
    }
};