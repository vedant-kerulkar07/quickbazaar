
import {
    getCustomerCartService,
    addProductToCartService,
    updateCartItemQuantityService,
    removeCartItemService,
    clearCustomerCartService
} from "../services/cartService.js";

// ======================================
// GET CUSTOMER CART
// ======================================
export const getCustomerCart = async (req, res) => {
    try {
        const cart = await getCustomerCartService(
            req.user.user_id
        );

        return res.status(200).json({
            success: true,
            message: "Cart fetched successfully.",
            data: cart
        });

    } catch (error) {
        console.error("Get customer cart error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to fetch cart."
        });
    }
};

// ======================================
// ADD PRODUCT TO CART
// ======================================
export const addProductToCart = async (req, res) => {
    try {
        const { product_id, quantity, address_id } = req.body;

        const result = await addProductToCartService(
            req.user.user_id,
            product_id,
            quantity,
            address_id
        );

        return res.status(200).json({
            success: true,
            message: "Product added to cart successfully.",
            data: result
        });

    } catch (error) {
        console.error("Add product to cart error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to add product to cart."
        });
    }
};

// ======================================
// UPDATE CART ITEM QUANTITY
// ======================================
export const updateCartItemQuantity = async (req, res) => {
    try {
        const { quantity, address_id } = req.body;

        const result = await updateCartItemQuantityService(
            req.user.user_id,
            req.params.itemId,
            quantity,
            address_id
        );

        return res.status(200).json({
            success: true,
            message: "Cart item quantity updated successfully.",
            data: result
        });

    } catch (error) {
        console.error("Update cart item error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to update cart item."
        });
    }
};

// ======================================
// REMOVE CART ITEM
// ======================================
export const removeCartItem = async (req, res) => {
    try {
        await removeCartItemService(
            req.user.user_id,
            req.params.itemId
        );

        return res.status(200).json({
            success: true,
            message: "Cart item removed successfully."
        });

    } catch (error) {
        console.error("Remove cart item error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to remove cart item."
        });
    }
};

// ======================================
// CLEAR CUSTOMER CART
// ======================================
export const clearCustomerCart = async (req, res) => {
    try {
        const result = await clearCustomerCartService(
            req.user.user_id
        );

        return res.status(200).json({
            success: true,
            message: "Cart cleared successfully.",
            data: result
        });

    } catch (error) {
        console.error("Clear customer cart error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Unable to clear cart."
        });
    }
};
