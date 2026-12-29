
import {
    getCustomerProductsService,
    getCustomerProductDetailsService
} from "../services/customerProductService.js";

// ======================================
// GET CUSTOMER PRODUCTS
// ======================================
export const getCustomerProducts = async (req, res) => {
    try {
        const result = await getCustomerProductsService({
            shopId: req.query.shopId,
            search: req.query.search,
            categoryId: req.query.categoryId,
            minPrice: req.query.minPrice,
            maxPrice: req.query.maxPrice,
            sort: req.query.sort,
            page: req.query.page,
            limit: req.query.limit,
            addressId: req.query.addressId,
            latitude: req.query.latitude,
            longitude: req.query.longitude,
            customerId: req.user?.user_id
        });

        return res.status(200).json({
            success: true,
            message: "Products fetched successfully.",
            data: result.products,
            pagination: result.pagination
        });

    } catch (error) {
        console.error("Get customer products error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to fetch products."
        });
    }
};

// ======================================
// GET PRODUCTS OF A PARTICULAR SHOP
// ======================================
export const getCustomerShopProducts = async (req, res) => {
    try {
        const result = await getCustomerProductsService({
            shopId: req.params.shopId,
            search: req.query.search,
            categoryId: req.query.categoryId,
            minPrice: req.query.minPrice,
            maxPrice: req.query.maxPrice,
            sort: req.query.sort,
            page: req.query.page,
            limit: req.query.limit,
            addressId: req.query.addressId,
            latitude: req.query.latitude,
            longitude: req.query.longitude,
            customerId: req.user?.user_id
        });

        return res.status(200).json({
            success: true,
            message: "Shop products fetched successfully.",
            data: result.products,
            pagination: result.pagination
        });

    } catch (error) {
        console.error("Get customer shop products error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to fetch shop products."
        });
    }
};

// ======================================
// GET PRODUCTS BY CATEGORY
// ======================================
export const getCustomerCategoryProducts = async (req, res) => {
    try {
        const result = await getCustomerProductsService({
            shopId: req.query.shopId,
            categoryId: req.params.categoryId,
            search: req.query.search,
            minPrice: req.query.minPrice,
            maxPrice: req.query.maxPrice,
            sort: req.query.sort,
            page: req.query.page,
            limit: req.query.limit,
            addressId: req.query.addressId,
            latitude: req.query.latitude,
            longitude: req.query.longitude,
            customerId: req.user?.user_id
        });

        return res.status(200).json({
            success: true,
            message: "Category products fetched successfully.",
            data: result.products,
            pagination: result.pagination
        });

    } catch (error) {
        console.error("Get category products error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to fetch category products."
        });
    }
};

// ======================================
// GET CUSTOMER PRODUCT DETAILS
// ======================================
export const getCustomerProductDetails = async (req, res) => {
    try {
        const product = await getCustomerProductDetailsService(
            req.params.productId,
            {
                addressId: req.query.addressId,
                latitude: req.query.latitude,
                longitude: req.query.longitude,
                customerId: req.user?.user_id
            }
        );

        return res.status(200).json({
            success: true,
            message: "Product details fetched successfully.",
            data: product
        });

    } catch (error) {
        console.error("Get customer product details error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to fetch product details."
        });
    }
};
