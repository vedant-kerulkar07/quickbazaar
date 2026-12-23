import {
    createDeliveryBoyAccountService,
    approveDeliveryBoyAccountService,
    createDeliveryBoyProfileService,
    getAllDeliveryBoysService,
    getDeliveryBoyDetailsService,
    updateDeliveryBoyProfileService,
    updateDeliveryBoyAvailabilityService,
    getAllDeliveryBoyPerformanceService,
    getDeliveryBoyPerformanceByIdService,
    resendDeliveryBoyInvitationService,
    getActiveDeliveryTrackingService
} from "../services/deliveryBoyService.js";

export const resendDeliveryBoyInvitation = async (req, res) => {
    try {
        const result = await resendDeliveryBoyInvitationService(
            req.params.deliveryBoyId
        );

        return res.status(200).json({
            success: true,
            message: result.message,
            data: result
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to resend Delivery Partner invitation."
        });
    }
};

// ======================================
// CREATE DELIVERY BOY ACCOUNT
// ADMIN
// ======================================
export const createDeliveryBoyAccount = async (req, res) => {
    try {
        const result = await createDeliveryBoyAccountService(req.body);

        return res.status(201).json({
            success: true,
            message: result.message,
            data: result
        });

    } catch (error) {
        console.error("CREATE DELIVERY BOY ACCOUNT ERROR:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "Email or phone number already exists."
            });
        }

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to create Delivery Partner account."
        });
    }
};

// ======================================
// APPROVE DELIVERY BOY ACCOUNT
// ADMIN
// ======================================
export const approveDeliveryBoy = async (req, res) => {
    try {
        const result = await approveDeliveryBoyAccountService(
            req.params.deliveryBoyId
        );

        return res.status(200).json({
            success: true,
            message: result.message,
            data: result
        });

    } catch (error) {
        console.error("APPROVE DELIVERY BOY ERROR:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to approve Delivery Partner account."
        });
    }
};

// ======================================
// CREATE DELIVERY BOY PROFILE
// EXISTING FUNCTION
// ======================================
export const createDeliveryBoy = async (req, res) => {
    try {
        const { delivery_boy_id } = req.body;

        const profileId = await createDeliveryBoyProfileService(
            delivery_boy_id,
            req.body
        );

        return res.status(201).json({
            success: true,
            message: "Delivery boy profile created successfully",
            data: {
                profile_id: profileId,
                delivery_boy_id
            }
        });

    } catch (error) {
        const statusCode =
            error.message === "INVALID_DELIVERY_BOY" ? 404 : 400;

        return res.status(statusCode).json({
            success: false,
            message: error.message
        });
    }
};

// ======================================
// GET ALL DELIVERY BOYS
// ======================================
export const getDeliveryBoys = async (req, res) => {
    try {
        const result = await getAllDeliveryBoysService(req.query);

        return res.status(200).json({
            success: true,
            message: "Delivery boys fetched successfully",
            data: result.deliveryBoys,
            pagination: result.pagination
        });

    } catch (error) {
        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

// ======================================
// GET DELIVERY BOY DETAILS
// ======================================
export const getDeliveryBoyDetails = async (req, res) => {
    try {
        const deliveryBoy = await getDeliveryBoyDetailsService(
            req.params.deliveryBoyId
        );

        return res.status(200).json({
            success: true,
            message: "Delivery boy details fetched successfully",
            data: deliveryBoy
        });

    } catch (error) {
        const statusCode =
            error.message === "Delivery boy not found" ? 404 : 400;

        return res.status(statusCode).json({
            success: false,
            message: error.message
        });
    }
};

// ======================================
// UPDATE DELIVERY BOY PROFILE
// ======================================
export const updateDeliveryBoy = async (req, res) => {
    try {
        await updateDeliveryBoyProfileService(
            req.params.deliveryBoyId,
            req.body
        );

        return res.status(200).json({
            success: true,
            message: "Delivery boy profile updated successfully"
        });

    } catch (error) {
        const statusCode =
            error.message === "Delivery boy not found" ||
            error.message === "Delivery boy profile not found"
                ? 404
                : 400;

        return res.status(statusCode).json({
            success: false,
            message: error.message
        });
    }
};

// ======================================
// UPDATE DELIVERY BOY AVAILABILITY
// ======================================
export const updateDeliveryBoyAvailability = async (req, res) => {
    try {
        const { is_available } = req.body;

        await updateDeliveryBoyAvailabilityService(
            req.params.deliveryBoyId,
            is_available
        );

        return res.status(200).json({
            success: true,
            message: "Delivery boy availability updated successfully"
        });

    } catch (error) {
        const statusCode =
            error.message === "Delivery boy not found" ||
            error.message === "Delivery boy profile not found"
                ? 404
                : 400;

        return res.status(statusCode).json({
            success: false,
            message: error.message
        });
    }
};

// ======================================
// GET ALL DELIVERY BOY PERFORMANCE
// ADMIN
// ======================================
export const getAllDeliveryBoyPerformance = async (req, res) => {
    try {
        const result = await getAllDeliveryBoyPerformanceService();

        return res.status(200).json({
            success: true,
            message: "Delivery boy performance fetched successfully",
            data: result
        });

    } catch (error) {
        console.error("GET DELIVERY BOY PERFORMANCE ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch delivery boy performance"
        });
    }
};

// ======================================
// GET SINGLE DELIVERY BOY PERFORMANCE
// ADMIN
// ======================================
export const getDeliveryBoyPerformance = async (req, res) => {
    try {
        const result = await getDeliveryBoyPerformanceByIdService(
            req.params.deliveryBoyId
        );

        return res.status(200).json({
            success: true,
            message: "Delivery boy performance fetched successfully",
            data: result
        });

    } catch (error) {
        const statusCode =
            error.message === "Delivery boy not found" ? 404 : 400;

        return res.status(statusCode).json({
            success: false,
            message: error.message
        });
    }
};

export const getAdminActiveDeliveryTracking = async (req, res) => {
    try {
        const tracking = await getActiveDeliveryTrackingService();
        return res.status(200).json({
            success: true,
            message: "Active delivery tracking fetched successfully",
            data: tracking
        });
    } catch (error) {
        console.error("GET ACTIVE DELIVERY TRACKING ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch active delivery tracking"
        });
    }
};