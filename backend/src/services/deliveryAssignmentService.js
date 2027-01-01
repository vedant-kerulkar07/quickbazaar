
import {
    getOrdersReadyForAssignment,
    autoAssignDeliveryBoyToOrder
} from "../models/deliveryAssignmentModel.js";

// ======================================
// RUN AUTOMATIC DELIVERY ASSIGNMENT
// ======================================
export const runAutomaticDeliveryAssignmentService = async () => {
    const orders = await getOrdersReadyForAssignment();

    const results = {
        total_orders: orders.length,
        assigned: [],
        unassigned: [],
        failed: []
    };

    for (const order of orders) {
        try {
            console.info("[QuickBazaar Assignment] assignment-location-source", {
                shopOrderId: order.shop_order_id,
                shopLatitude: order.shop_latitude,
                shopLongitude: order.shop_longitude
            });
            const assignment = await autoAssignDeliveryBoyToOrder(
                order.shop_order_id
            );

            if (assignment) {
                console.info("[QuickBazaar Assignment] delivery-boy-selected", {
                    shopOrderId: order.shop_order_id,
                    deliveryBoyId: assignment.delivery_boy_id,
                    distanceKm: assignment.distance_km
                });
                results.assigned.push({
                    shop_order_id: order.shop_order_id,
                    delivery_boy_id: assignment.delivery_boy_id,
                    delivery_boy_name: assignment.full_name,
                    distance_km: assignment.distance_km
                });

            } else {
                results.unassigned.push({
                    shop_order_id: order.shop_order_id,
                    reason: "No suitable delivery boy available"
                });
            }

        } catch (error) {
            console.error(
                `Assignment failed for order ${order.shop_order_id}:`,
                error.message
            );

            results.failed.push({
                shop_order_id: order.shop_order_id,
                reason: error.message,
                shop_id: order.shop_id,
                shop_name: order.shop_name,
                shop_latitude: order.shop_latitude,
                shop_longitude: order.shop_longitude
            });
        }
    }

    return results;
};
