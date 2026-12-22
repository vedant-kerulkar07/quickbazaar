
import {
    createCustomerAddressService,
    getCustomerAddressesService,
    getCustomerAddressDetailsService,
    updateCustomerAddressService,
    deleteCustomerAddressService,
    setDefaultCustomerAddressService
} from "../services/customerAddressService.js";

// ======================================
// CREATE CUSTOMER ADDRESS
// ======================================
export const createCustomerAddress = async (req, res) => {
    try {
        const address = await createCustomerAddressService(
            req.user.user_id,
            req.body
        );

        return res.status(201).json({
            success: true,
            message: "Address created successfully",
            data: address
        });
    } catch (error) {
        console.error("Create customer address error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || "Failed to create address"
        });
    }
};

// ======================================
// GET CUSTOMER ADDRESSES
// ======================================
export const getCustomerAddresses = async (req, res) => {
    try {
        const addresses = await getCustomerAddressesService(
            req.user.user_id
        );

        return res.status(200).json({
            success: true,
            message: "Addresses fetched successfully",
            data: addresses
        });
    } catch (error) {
        console.error("Get customer addresses error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || "Failed to fetch addresses"
        });
    }
};

// ======================================
// GET CUSTOMER ADDRESS DETAILS
// ======================================
export const getCustomerAddressDetails = async (req, res) => {
    try {
        const address = await getCustomerAddressDetailsService(
            req.user.user_id,
            req.params.addressId
        );

        return res.status(200).json({
            success: true,
            message: "Address details fetched successfully",
            data: address
        });
    } catch (error) {
        console.error("Get customer address details error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || "Failed to fetch address details"
        });
    }
};

// ======================================
// UPDATE CUSTOMER ADDRESS
// ======================================
export const updateCustomerAddress = async (req, res) => {
    try {
        const address = await updateCustomerAddressService(
            req.user.user_id,
            req.params.addressId,
            req.body
        );

        return res.status(200).json({
            success: true,
            message: "Address updated successfully",
            data: address
        });
    } catch (error) {
        console.error("Update customer address error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || "Failed to update address"
        });
    }
};

// ======================================
// DELETE CUSTOMER ADDRESS
// ======================================
export const deleteCustomerAddress = async (req, res) => {
    try {
        await deleteCustomerAddressService(
            req.user.user_id,
            req.params.addressId
        );

        return res.status(200).json({
            success: true,
            message: "Address deleted successfully"
        });
    } catch (error) {
        console.error("Delete customer address error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || "Failed to delete address"
        });
    }
};

// ======================================
// SET DEFAULT CUSTOMER ADDRESS
// ======================================
export const setDefaultCustomerAddress = async (req, res) => {
    try {
        const address = await setDefaultCustomerAddressService(
            req.user.user_id,
            req.params.addressId
        );

        return res.status(200).json({
            success: true,
            message: "Default address updated successfully",
            data: address
        });
    } catch (error) {
        console.error("Set default customer address error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || "Failed to set default address"
        });
    }
};
