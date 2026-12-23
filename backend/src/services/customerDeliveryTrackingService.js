
import {
    getCustomerDeliveryTracking,
    getCustomerDeliveryLocationHistory
} from "../models/customerDeliveryTrackingModel.js";

// ======================================
// VALIDATE CUSTOMER AND ORDER IDS
// ======================================
const validateTrackingIds = ({
    customerId,
    shopOrderId
}) => {
    if (
        !Number.isInteger(Number(customerId)) ||
        Number(customerId) <= 0
    ) {
        throw new Error("INVALID_CUSTOMER_ID");
    }

    if (
        !Number.isInteger(Number(shopOrderId)) ||
        Number(shopOrderId) <= 0
    ) {
        throw new Error("INVALID_SHOP_ORDER_ID");
    }
};

// ======================================
// GET CUSTOMER DELIVERY TRACKING SERVICE
// ======================================
export const getCustomerDeliveryTrackingService = async ({
    customerId,
    shopOrderId
}) => {
    validateTrackingIds({
        customerId,
        shopOrderId
    });

    const tracking = await getCustomerDeliveryTracking(
        Number(customerId),
        Number(shopOrderId)
    );

    if (!tracking) {
        throw new Error("ORDER_NOT_FOUND");
    }

    return tracking;
};

// ======================================
// GET CUSTOMER DELIVERY LOCATION HISTORY
// SERVICE
// ======================================
export const getCustomerDeliveryLocationHistoryService = async ({
    customerId,
    shopOrderId
}) => {
    validateTrackingIds({
        customerId,
        shopOrderId
    });

    const history = await getCustomerDeliveryLocationHistory(
        Number(customerId),
        Number(shopOrderId)
    );

    if (!history) {
        throw new Error("ORDER_NOT_FOUND");
    }

    return history;
};
