import {
    getMyShopHolidaysService,
    createMyShopHolidayService,
    updateMyShopHolidayService,
    changeMyShopHolidayStatusService,
    deleteMyShopHolidayService
} from "../services/ownerHolidayService.js";

// ======================================
// HANDLE ERRORS
// ======================================
const handleError = (res, error, action) => {
    if (error.statusCode) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message
        });
    }

    console.error(`${action} Error:`, error);

    const messages = {
        "Get Shop Holidays": "Failed to fetch shop holidays.",
        "Create Shop Holiday": "Failed to create shop holiday.",
        "Update Shop Holiday": "Failed to update shop holiday.",
        "Change Shop Holiday Status": "Failed to update holiday status.",
        "Delete Shop Holiday": "Failed to delete shop holiday."
    };

    return res.status(500).json({
        success: false,
        message: messages[action] || "Internal server error."
    });
};

// ======================================
// GET MY SHOP HOLIDAYS
// ======================================
export const getMyShopHolidays = async (req, res) => {
    try {
        const holidays = await getMyShopHolidaysService(
            req.params.id,
            req.user.user_id
        );

        return res.status(200).json({
            success: true,
            data: holidays
        });

    } catch (error) {
        return handleError(res, error, "Get Shop Holidays");
    }
};

// ======================================
// CREATE SHOP HOLIDAY
// ======================================
export const createMyShopHoliday = async (req, res) => {
    try {
        const result = await createMyShopHolidayService(
            req.params.id,
            req.user.user_id,
            req.body
        );

        return res.status(201).json({
            success: true,
            message: "Shop holiday created successfully.",
            holiday_id: result.holiday_id
        });

    } catch (error) {
        return handleError(res, error, "Create Shop Holiday");
    }
};

// ======================================
// UPDATE SHOP HOLIDAY
// ======================================
export const updateMyShopHoliday = async (req, res) => {
    try {
        const result = await updateMyShopHolidayService(
            req.params.id,
            req.params.holidayId,
            req.user.user_id,
            req.body
        );

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        return handleError(res, error, "Update Shop Holiday");
    }
};

// ======================================
// CHANGE SHOP HOLIDAY STATUS
// ======================================
export const changeMyShopHolidayStatus = async (req, res) => {
    try {
        const result = await changeMyShopHolidayStatusService(
            req.params.id,
            req.params.holidayId,
            req.user.user_id,
            req.body?.is_active
        );

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Change Shop Holiday Status"
        );
    }
};

// ======================================
// DELETE SHOP HOLIDAY
// ======================================
export const deleteMyShopHoliday = async (req, res) => {
    try {
        const result = await deleteMyShopHolidayService(
            req.params.id,
            req.params.holidayId,
            req.user.user_id
        );

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        return handleError(res, error, "Delete Shop Holiday");
    }
};