
import {
    createCustomerAddress,
    getCustomerAddresses,
    getCustomerAddressById,
    updateCustomerAddress,
    deleteCustomerAddress,
    setDefaultCustomerAddress
} from "../models/customerAddressModel.js";

// ======================================
// CREATE SERVICE ERROR
// ======================================
const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// ======================================
// VALIDATE POSITIVE INTEGER
// ======================================
const isPositiveInteger = (value) => {
    return Number.isInteger(Number(value)) &&
        Number(value) > 0;
};

// ======================================
// VALIDATE ADDRESS DATA
// ======================================
export const validateAddressData = (data) => {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createError("Invalid address data");
    }

    const {
        full_name,
        phone,
        address_type,
        address_line,
        city,
        state,
        postal_code
    } = data;

    if (
        typeof full_name !== "string" ||
        typeof phone !== "string" ||
        typeof address_line !== "string" ||
        typeof city !== "string" ||
        typeof state !== "string" ||
        typeof postal_code !== "string"
    ) {
        throw createError("Invalid address data");
    }

    if (
        !full_name.trim() ||
        !phone.trim() ||
        !address_line.trim() ||
        !city.trim() ||
        !state.trim() ||
        !postal_code.trim()
    ) {
        throw createError(
            "Full name, phone, address, city, state and postal code are required"
        );
    }

    if (full_name.trim().length > 100) {
        throw createError("Full name cannot exceed 100 characters");
    }

    if (!/^[0-9]{10,15}$/.test(phone.trim())) {
        throw createError("Phone number must contain 10 to 15 digits");
    }

    if (
        address_type !== undefined &&
        !["home", "work", "other"].includes(address_type)
    ) {
        throw createError("Invalid address type");
    }

    if (
        data.landmark !== undefined &&
        data.landmark !== null &&
        typeof data.landmark !== "string"
    ) {
        throw createError("Invalid landmark");
    }

    if (address_line.trim().length > 255) {
        throw createError("Address line cannot exceed 255 characters");
    }

    if (data.landmark && data.landmark.trim().length > 150) {
        throw createError("Landmark cannot exceed 150 characters");
    }

    if (city.trim().length > 100) {
        throw createError("City cannot exceed 100 characters");
    }

    if (state.trim().length > 100) {
        throw createError("State cannot exceed 100 characters");
    }

    if (!/^[0-9]{6}$/.test(postal_code.trim())) {
        throw createError("Postal code must be a valid 6-digit PIN code");
    }

    if (
        data.latitude === undefined ||
        data.latitude === null ||
        data.latitude === "" ||
        (typeof data.latitude === "string" && !data.latitude.trim()) ||
        (
            !Number.isFinite(Number(data.latitude)) ||
            Number(data.latitude) < -90 ||
            Number(data.latitude) > 90
        )
    ) {
        throw createError("Invalid latitude");
    }

    if (
        data.longitude === undefined ||
        data.longitude === null ||
        data.longitude === "" ||
        (typeof data.longitude === "string" && !data.longitude.trim()) ||
        (
            !Number.isFinite(Number(data.longitude)) ||
            Number(data.longitude) < -180 ||
            Number(data.longitude) > 180
        )
    ) {
        throw createError("Invalid longitude");
    }

    if (
        data.is_default !== undefined &&
        ![true, false, 0, 1].includes(data.is_default)
    ) {
        throw createError("is_default must be true or false");
    }
};

// ======================================
// GET CUSTOMER ADDRESSES SERVICE
// ======================================
export const getCustomerAddressesService = async (customerId) => {
    if (!isPositiveInteger(customerId)) {
        throw createError("Invalid customer ID");
    }

    return await getCustomerAddresses(customerId);
};

// ======================================
// GET ADDRESS DETAILS SERVICE
// ======================================
export const getCustomerAddressDetailsService = async (
    customerId,
    addressId
) => {
    if (!isPositiveInteger(customerId)) {
        throw createError("Invalid customer ID");
    }

    if (!isPositiveInteger(addressId)) {
        throw createError("Invalid address ID");
    }

    const address = await getCustomerAddressById(
        customerId,
        addressId
    );

    if (!address) {
        throw createError("Address not found", 404);
    }

    return address;
};

// ======================================
// CREATE ADDRESS SERVICE
// ======================================
export const createCustomerAddressService = async (
    customerId,
    addressData
) => {
    if (!isPositiveInteger(customerId)) {
        throw createError("Invalid customer ID");
    }

    validateAddressData(addressData);

    const addresses = await getCustomerAddresses(customerId);

    const isDefault =
        addressData.is_default === true ||
        addressData.is_default === 1 ||
        addresses.length === 0;

    const addressId = await createCustomerAddress(
        customerId,
        {
            ...addressData,
            is_default: isDefault
        }
    );

    return await getCustomerAddressById(
        customerId,
        addressId
    );
};

// ======================================
// UPDATE ADDRESS SERVICE
// ======================================
export const updateCustomerAddressService = async (
    customerId,
    addressId,
    addressData
) => {
    if (!isPositiveInteger(customerId)) {
        throw createError("Invalid customer ID");
    }

    if (!isPositiveInteger(addressId)) {
        throw createError("Invalid address ID");
    }

    if (!addressData || typeof addressData !== "object" || Array.isArray(addressData)) {
        throw createError("Invalid address data");
    }

    const existingAddress = await getCustomerAddressById(
        customerId,
        addressId
    );

    if (!existingAddress) {
        throw createError("Address not found", 404);
    }

    const locationFields = [
        "address_line",
        "landmark",
        "city",
        "state",
        "postal_code"
    ];
    const locationChanged = locationFields.some(
        (field) =>
            addressData[field] !== undefined &&
            String(addressData[field] ?? "").trim() !==
                String(existingAddress[field] ?? "").trim()
    );
    const coordinatesProvided =
        addressData.latitude !== undefined &&
        addressData.latitude !== null &&
        addressData.latitude !== "" &&
        addressData.longitude !== undefined &&
        addressData.longitude !== null &&
        addressData.longitude !== "";

    if (locationChanged && !coordinatesProvided) {
        throw createError(
            "Confirm the updated address location before saving"
        );
    }

    const mergedAddress = {
        ...existingAddress,
        ...addressData
    };

    const hasCoordinatePair =
        mergedAddress.latitude !== undefined &&
        mergedAddress.latitude !== null &&
        mergedAddress.latitude !== "" &&
        mergedAddress.longitude !== undefined &&
        mergedAddress.longitude !== null &&
        mergedAddress.longitude !== "";
    if (!hasCoordinatePair) {
        throw createError("Confirm a valid delivery location before saving");
    }

    validateAddressData(mergedAddress);

    const updated = await updateCustomerAddress(
        customerId,
        addressId,
        mergedAddress
    );

    if (!updated) {
        throw createError("Failed to update address", 500);
    }

    return await getCustomerAddressById(
        customerId,
        addressId
    );
};

// ======================================
// DELETE ADDRESS SERVICE
// ======================================
export const deleteCustomerAddressService = async (
    customerId,
    addressId
) => {
    if (!isPositiveInteger(customerId)) {
        throw createError("Invalid customer ID");
    }

    if (!isPositiveInteger(addressId)) {
        throw createError("Invalid address ID");
    }

    const address = await getCustomerAddressById(
        customerId,
        addressId
    );

    if (!address) {
        throw createError("Address not found", 404);
    }

    const deleted = await deleteCustomerAddress(
        customerId,
        addressId
    );

    if (!deleted) {
        throw createError("Failed to delete address", 500);
    }

    return true;
};

// ======================================
// SET DEFAULT ADDRESS SERVICE
// ======================================
export const setDefaultCustomerAddressService = async (
    customerId,
    addressId
) => {
    if (!isPositiveInteger(customerId)) {
        throw createError("Invalid customer ID");
    }

    if (!isPositiveInteger(addressId)) {
        throw createError("Invalid address ID");
    }

    const updated = await setDefaultCustomerAddress(
        customerId,
        addressId
    );

    if (!updated) {
        throw createError("Address not found", 404);
    }

    return await getCustomerAddressById(
        customerId,
        addressId
    );
};
