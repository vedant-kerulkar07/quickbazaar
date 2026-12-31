import {
    getOwnerOrders,
    getOwnerOrderDetails,
    updateOwnerOrderStatus
} from "../models/ownerOrderModel.js";
import {
    publishCommittedOutboxEvents
} from "./backgroundJobOutboxService.js";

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

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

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
        throw createError(message);
    }

    return id;
};

const validateDate = (value, fieldName) => {
    if (!value) return "";
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ||
        new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value
    ) {
        throw createError(`Invalid ${fieldName}`);
    }
    return value;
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
        throw createError("Limit cannot exceed 100");
    }

    const shopId = query.shopId
        ? validateId(query.shopId, "Invalid shop ID")
        : null;

    const status = query.status || "";

    if (
        status &&
        !allowedOrderStatuses.includes(status)
    ) {
        throw createError("Invalid order status");
    }

    const search = typeof query.search === "string"
        ? query.search.trim()
        : "";
    if (search.length > 100) {
        throw createError("Search cannot exceed 100 characters");
    }
    const dateFrom = validateDate(query.dateFrom, "start date");
    const dateTo = validateDate(query.dateTo, "end date");
    if (dateFrom && dateTo && dateFrom > dateTo) {
        throw createError("Start date cannot be later than end date");
    }

    return await getOwnerOrders(ownerId, {
        shopId,
        status,
        search,
        dateFrom,
        dateTo,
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
        throw createError("Order not found", 404);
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
        throw createError("Invalid order status");
    }

    const order = await getOwnerOrderDetails(
        ownerId,
        shopOrderId
    );

    if (!order) {
        throw createError("Order not found", 404);
    }

    const currentStatus = order.order_status;

    // Prevent updates to final orders.
    if (
        currentStatus === "completed" ||
        currentStatus === "cancelled"
    ) {
        throw createError(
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
        throw createError(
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
        throw createError(
            "Order cannot be cancelled after delivery has started"
        );
    }

    try {
        await updateOwnerOrderStatus(
            ownerId,
            shopOrderId,
            status
        );
        if (status === "ready_for_pickup") {
            await publishCommittedOutboxEvents(
                "delivery_assignment",
                shopOrderId,
                null
            );
        }

        return {
            shop_order_id: shopOrderId,
            previous_status: currentStatus,
            current_status: status,
            stock_restored: status === "cancelled"
        };

    } catch (error) {
        if (error.message === "ORDER_NOT_FOUND") {
            throw createError("Order not found", 404);
        }

        if (error.message === "ORDER_ALREADY_FINAL") {
            throw createError(
                "Completed or cancelled orders cannot be updated"
            );
        }

        if (error.message === "DELIVERY_ALREADY_STARTED") {
            throw createError(
                "Order cannot be cancelled after delivery has started"
            );
        }

        throw createError(
            "Unable to update order status. Please try again.",
            500
        );
    }
};