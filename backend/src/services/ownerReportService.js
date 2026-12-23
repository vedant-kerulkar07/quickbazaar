import { getOwnerReports } from "../models/ownerReportModel.js";

const validateDate = (value, fieldName) => {
    if (value === undefined || value === "") return "";
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ||
        new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value
    ) {
        const error = new Error(`Invalid ${fieldName} date.`);
        error.statusCode = 400;
        throw error;
    }
    return value;
};

export const getOwnerReportsService = async (ownerId, query = {}) => {
    const dateFrom = validateDate(query.date_from, "start");
    const dateTo = validateDate(query.date_to, "end");
    if (dateFrom && dateTo && dateFrom > dateTo) {
        const error = new Error("Start date cannot be later than end date.");
        error.statusCode = 400;
        throw error;
    }
    return getOwnerReports(ownerId, { dateFrom, dateTo });
};
