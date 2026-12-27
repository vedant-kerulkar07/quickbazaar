import {
    createShop,
    getShopsByOwner,
    getShopByOwner,
    updateOwnerShop
} from "../models/ownerShopModel.js";

// ======================================
// CREATE SERVICE ERROR
// ======================================
const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// ======================================
// VALIDATE SHOP ID
// ======================================
const validateShopId = (shopId) => {
    const id = Number(shopId);

    if (!Number.isSafeInteger(id) || id < 1) {
        throw createError("Invalid shop ID");
    }

    return id;
};

// ======================================
// GENERATE SHOP SLUG
// ======================================
export const generateShopSlug = (shopName) => {
    const baseSlug = shopName
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    return `${baseSlug}-${Date.now().toString(36)}`;
};

// ======================================
// VALIDATE SHOP DATA
// ======================================
export const validateShopData = (data, isUpdate = false) => {
    const {
        shop_name,
        description,
        phone,
        email,
        address_line,
        city,
        state,
        postal_code,
        latitude,
        longitude
    } = data || {};

    if (
        !shop_name ||
        !address_line ||
        !city ||
        !state ||
        !postal_code
    ) {
        throw createError(
            isUpdate
                ? "Shop name and complete address are required"
                : "Shop name, address, city, state and postal code are required"
        );
    }

    if (
        typeof shop_name !== "string" ||
        typeof address_line !== "string" ||
        typeof city !== "string" ||
        typeof state !== "string" ||
        typeof postal_code !== "string" ||
        (
            description !== undefined &&
            description !== null &&
            typeof description !== "string"
        ) ||
        (
            phone !== undefined &&
            phone !== null &&
            typeof phone !== "string"
        ) ||
        (
            email !== undefined &&
            email !== null &&
            typeof email !== "string"
        )
    ) {
        throw createError("Invalid input data");
    }

    const cleanShopName = shop_name.trim();
    const cleanAddress = address_line.trim();
    const cleanCity = city.trim();
    const cleanState = state.trim();
    const cleanPostalCode = postal_code.trim();

    // Shop name
    if (
        cleanShopName.length < 2 ||
        cleanShopName.length > 150
    ) {
        throw createError(
            "Shop name must contain 2 to 150 characters"
        );
    }

    // Address fields
    if (
        !cleanAddress ||
        !cleanCity ||
        !cleanState ||
        !cleanPostalCode ||
        cleanAddress.length > 255 ||
        cleanCity.length > 100 ||
        cleanState.length > 100 ||
        cleanPostalCode.length > 10
    ) {
        throw createError(
            "One or more address fields have invalid lengths"
        );
    }

    // Postal code
    if (!/^[a-zA-Z0-9 -]{3,10}$/.test(cleanPostalCode)) {
        throw createError("Please provide a valid postal code");
    }

    // Phone
    const cleanPhone = phone?.trim() || null;

    if (
        cleanPhone &&
        !/^[0-9]{10,15}$/.test(cleanPhone)
    ) {
        throw createError("Please provide a valid shop phone number");
    }

    // Email
    const cleanEmail = email?.trim().toLowerCase() || null;

    if (
        cleanEmail &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
        throw createError("Please provide a valid shop email");
    }

    // Latitude
    if (
        latitude !== undefined &&
        latitude !== null &&
        latitude !== "" &&
        !(typeof latitude === "string" && !latitude.trim()) &&
        (
            !Number.isFinite(Number(latitude)) ||
            Number(latitude) < -90 ||
            Number(latitude) > 90
        )
    ) {
        throw createError("Invalid latitude");
    }

    // Longitude
    if (
        longitude !== undefined &&
        longitude !== null &&
        longitude !== "" &&
        !(typeof longitude === "string" && !longitude.trim()) &&
        (
            !Number.isFinite(Number(longitude)) ||
            Number(longitude) < -180 ||
            Number(longitude) > 180
        )
    ) {
        throw createError("Invalid longitude");
    }

    const hasLatitude =
        latitude !== undefined &&
        latitude !== null &&
        latitude !== "";
    const hasLongitude =
        longitude !== undefined &&
        longitude !== null &&
        longitude !== "";

    if (hasLatitude !== hasLongitude) {
        throw createError("Both latitude and longitude are required");
    }

    if (!hasLatitude && !hasLongitude) {
        throw createError("Shop latitude and longitude are required");
    }

    return {
        shop_name: cleanShopName,
        description: description?.trim() || null,
        phone: cleanPhone,
        email: cleanEmail,
        address_line: cleanAddress,
        city: cleanCity,
        state: cleanState,
        postal_code: cleanPostalCode,
        latitude:
            latitude === undefined || latitude === null || latitude === ""
                ? null
                : Number(latitude),
        longitude:
            longitude === undefined || longitude === null || longitude === ""
                ? null
                : Number(longitude)
    };
};

// ======================================
// CREATE SHOP SERVICE
// ======================================
export const createOwnerShopService = async (ownerId, data) => {
    const shopData = validateShopData(data);

    const slug = generateShopSlug(shopData.shop_name);

    const shopId = await createShop({
        shop_owner_id: ownerId,
        ...shopData,
        slug
    });

    return {
        shop: {
            shop_id: shopId,
            shop_name: shopData.shop_name,
            slug,
            status: "pending"
        }
    };
};

// ======================================
// GET MY SHOPS SERVICE
// ======================================
export const getMyShopsService = async (ownerId) => {
    return await getShopsByOwner(ownerId);
};

// ======================================
// GET MY SHOP DETAILS SERVICE
// ======================================
export const getMyShopDetailsService = async (
    shopId,
    ownerId
) => {
    const id = validateShopId(shopId);

    const shop = await getShopByOwner(id, ownerId);

    if (!shop) {
        throw createError(
            "Shop not found or you do not have access",
            404
        );
    }

    return shop;
};

// ======================================
// UPDATE MY SHOP SERVICE
// ======================================
export const updateMyShopService = async (
    shopId,
    ownerId,
    data
) => {
    const id = validateShopId(shopId);

    // Verify ownership
    const existingShop = await getShopByOwner(id, ownerId);

    if (!existingShop) {
        throw createError(
            "Shop not found or you do not have access",
            404
        );
    }

    const shopData = validateShopData(data, true);

    // Keep old slug unless shop name changes
    let slug = existingShop.slug;

    if (shopData.shop_name !== existingShop.shop_name) {
        slug = generateShopSlug(shopData.shop_name);
    }

    await updateOwnerShop(id, ownerId, {
        ...shopData,
        slug
    });

    return {
        message: "Shop details updated successfully"
    };
};