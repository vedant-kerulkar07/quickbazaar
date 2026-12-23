import { getCustomerNotificationEvents } from "../models/customerNotificationModel.js";

export const getCustomerNotificationsService = async (
    customerId,
    query = {}
) => {
    if (!Number.isSafeInteger(Number(customerId)) || Number(customerId) <= 0) {
        const error = new Error("Invalid customer ID");
        error.statusCode = 400;
        throw error;
    }

    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 20);
    if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > 100
    ) {
        const error = new Error("Invalid pagination values");
        error.statusCode = 400;
        throw error;
    }

    const notifications = await getCustomerNotificationEvents(
        Number(customerId)
    );
    const offset = (page - 1) * limit;

    return {
        items: notifications.slice(offset, offset + limit),
        pagination: {
            page,
            limit,
            total: notifications.length,
            total_pages: Math.ceil(notifications.length / limit)
        }
    };
};
