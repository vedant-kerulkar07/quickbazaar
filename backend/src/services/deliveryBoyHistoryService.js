import { getDeliveryHistory } from "../models/deliveryBoyHistoryModel.js";

const createError = (message) => {
    const error = new Error(message);
    error.statusCode = 400;
    return error;
};

const validStatuses = [
    "assigned",
    "accepted",
    "picked_up",
    "in_transit",
    "delivered",
    "failed",
    "rejected"
];

const validDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
};

export const getDeliveryHistoryService = async (
    deliveryBoyId,
    query = {}
) => {
    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 20);
    if (!Number.isInteger(page) || page < 1) {
        throw createError("Invalid page number.");
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw createError("Limit must be between 1 and 100.");
    }
    if (query.status && !validStatuses.includes(query.status)) {
        throw createError("Invalid delivery status.");
    }
    if (query.date_from && !validDate(query.date_from)) {
        throw createError("Invalid start date.");
    }
    if (query.date_to && !validDate(query.date_to)) {
        throw createError("Invalid end date.");
    }
    if (
        query.date_from &&
        query.date_to &&
        query.date_from > query.date_to
    ) {
        throw createError("Start date cannot be later than end date.");
    }

    return await getDeliveryHistory(deliveryBoyId, {
        page,
        limit,
        status: query.status || null,
        dateFrom: query.date_from || null,
        dateTo: query.date_to || null
    });
};
