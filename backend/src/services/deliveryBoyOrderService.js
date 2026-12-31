
import {
    getDeliveryBoyAssignedOrders,
    getDeliveryBoyOrderDetails,
    acceptDeliveryBoyOrder,
    markDeliveryOrderAsPickedUp,
    markDeliveryOrderAsInTransit,
    markDeliveryOrderAsDelivered,
    markDeliveryOrderAsFailed,
    rejectDeliveryBoyOrder
} from "../models/deliveryBoyOrderModel.js";
import {
    publishCommittedOutboxEvents
} from "./backgroundJobOutboxService.js";

// ======================================
// VALIDATE POSITIVE INTEGER
// ======================================
const isPositiveInteger = (value) => {
    return (
        Number.isInteger(Number(value)) &&
        Number(value) > 0
    );
};

// ======================================
// GET DELIVERY BOY ASSIGNED ORDERS
// ======================================
export const getDeliveryBoyAssignedOrdersService = async (
    deliveryBoyId
) => {
    if (!isPositiveInteger(deliveryBoyId)) {
        throw new Error("INVALID_DELIVERY_BOY_ID");
    }

    return await getDeliveryBoyAssignedOrders(deliveryBoyId);
};

// ======================================
// GET DELIVERY BOY ORDER DETAILS
// ======================================
export const getDeliveryBoyOrderDetailsService = async (
    deliveryBoyId,
    shopOrderId
) => {
    if (!isPositiveInteger(deliveryBoyId)) {
        throw new Error("INVALID_DELIVERY_BOY_ID");
    }

    if (!isPositiveInteger(shopOrderId)) {
        throw new Error("INVALID_ORDER_ID");
    }

    const order = await getDeliveryBoyOrderDetails(
        deliveryBoyId,
        shopOrderId
    );

    if (!order) {
        throw new Error("ORDER_NOT_FOUND");
    }

    return order;
};

// ======================================
// ACCEPT DELIVERY BOY ORDER
// ======================================
export const acceptDeliveryBoyOrderService = async (
    deliveryBoyId,
    shopOrderId
) => {
    if (!isPositiveInteger(deliveryBoyId)) {
        throw new Error("INVALID_DELIVERY_BOY_ID");
    }

    if (!isPositiveInteger(shopOrderId)) {
        throw new Error("INVALID_ORDER_ID");
    }

    return await acceptDeliveryBoyOrder(
        deliveryBoyId,
        shopOrderId
    );
};

// ======================================
// MARK DELIVERY ORDER AS PICKED UP
// ======================================
export const markDeliveryOrderAsPickedUpService = async (
    deliveryBoyId,
    shopOrderId
) => {
    if (!isPositiveInteger(deliveryBoyId)) {
        throw new Error("INVALID_DELIVERY_BOY_ID");
    }

    if (!isPositiveInteger(shopOrderId)) {
        throw new Error("INVALID_ORDER_ID");
    }

    return await markDeliveryOrderAsPickedUp(
        deliveryBoyId,
        shopOrderId
    );
};

// ======================================
// MARK DELIVERY ORDER AS IN TRANSIT
// ======================================
export const markDeliveryOrderAsInTransitService = async (
    deliveryBoyId,
    shopOrderId
) => {
    if (!isPositiveInteger(deliveryBoyId)) {
        throw new Error("INVALID_DELIVERY_BOY_ID");
    }

    if (!isPositiveInteger(shopOrderId)) {
        throw new Error("INVALID_ORDER_ID");
    }

    return await markDeliveryOrderAsInTransit(
        deliveryBoyId,
        shopOrderId
    );
};

// ======================================
// MARK DELIVERY ORDER AS DELIVERED
// ======================================
export const markDeliveryOrderAsDeliveredService = async (
    deliveryBoyId,
    shopOrderId
) => {
    if (!isPositiveInteger(deliveryBoyId)) {
        throw new Error("INVALID_DELIVERY_BOY_ID");
    }

    if (!isPositiveInteger(shopOrderId)) {
        throw new Error("INVALID_ORDER_ID");
    }

    return await markDeliveryOrderAsDelivered(
        deliveryBoyId,
        shopOrderId
    );
};

// ======================================
// MARK DELIVERY ORDER AS FAILED
// ======================================
export const markDeliveryOrderAsFailedService = async (
    deliveryBoyId,
    shopOrderId,
    failureReason
) => {
    if (!isPositiveInteger(deliveryBoyId)) {
        throw new Error("INVALID_DELIVERY_BOY_ID");
    }

    if (!isPositiveInteger(shopOrderId)) {
        throw new Error("INVALID_ORDER_ID");
    }

    if (
        typeof failureReason !== "string" ||
        !failureReason.trim()
    ) {
        throw new Error("FAILURE_REASON_REQUIRED");
    }

    if (failureReason.trim().length > 500) {
        throw new Error("FAILURE_REASON_TOO_LONG");
    }

    const result = await markDeliveryOrderAsFailed(
        deliveryBoyId,
        shopOrderId,
        failureReason.trim()
    );
    if (result) {
        await publishCommittedOutboxEvents(
            "delivery_assignment",
            shopOrderId,
            null
        );
    }
    return result;
};

export const rejectDeliveryBoyOrderService = async (
    deliveryBoyId,
    shopOrderId,
    reason
) => {
    if (!isPositiveInteger(deliveryBoyId)) {
        throw new Error("INVALID_DELIVERY_BOY_ID");
    }
    if (!isPositiveInteger(shopOrderId)) {
        throw new Error("INVALID_ORDER_ID");
    }
    if (reason !== undefined && reason !== null) {
        if (typeof reason !== "string") {
            throw new Error("REJECTION_REASON_TOO_LONG");
        }
        if (reason.trim().length > 500) {
            throw new Error("REJECTION_REASON_TOO_LONG");
        }
    }
    const result = await rejectDeliveryBoyOrder(
        deliveryBoyId,
        shopOrderId,
        typeof reason === "string" ? reason.trim() : null
    );
    if (result) {
        await publishCommittedOutboxEvents(
            "delivery_assignment",
            shopOrderId,
            null
        );
    }
    return result;
};
