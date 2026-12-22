
import {
    runAutomaticDeliveryAssignmentService
} from "../services/deliveryAssignmentService.js";

// ======================================
// RUN AUTOMATIC DELIVERY ASSIGNMENT
// ======================================
export const runAutomaticDeliveryAssignment = async (req, res) => {
    try {
        const result = await runAutomaticDeliveryAssignmentService();

        return res.status(200).json({
            success: true,
            message: "Automatic delivery assignment completed",
            data: result
        });

    } catch (error) {
        console.error("Automatic assignment error:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Failed to run automatic assignment"
        });
    }
};
