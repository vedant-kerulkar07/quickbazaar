
import {
    getCustomerShopsService,
    getCustomerShopDetailsService
} from "../services/customerShopService.js";

// ======================================
// GET CUSTOMER SHOPS
// ======================================
export const getCustomerShops = async (req, res) => {
    try {
        const result = await getCustomerShopsService({
            search: req.query.search,
            city: req.query.city,
            page: req.query.page,
            limit: req.query.limit,
            addressId: req.query.addressId,
            customerId: req.user?.user_id,
            latitude: req.query.latitude,
            longitude: req.query.longitude
        });

        return res.status(200).json({
            success: true,
            message: "Shops fetched successfully.",
            data: result.shops,
            pagination: result.pagination
        });

    } catch (error) {
        console.error("Get customer shops error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to fetch shops."
        });
    }
};

// ======================================
// GET CUSTOMER SHOP DETAILS
// ======================================
export const getCustomerShopDetails = async (req, res) => {
    try {
        const shop = await getCustomerShopDetailsService(
            req.params.shopId
        );

        return res.status(200).json({
            success: true,
            message: "Shop details fetched successfully.",
            data: shop
        });

    } catch (error) {
        console.error("Get customer shop details error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to fetch shop details."
        });
    }
};
