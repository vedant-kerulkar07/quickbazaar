
import {
    getCustomerShops,
    getCustomerShopsWithCoverage,
    customerShopDiscoveryRequiresCoordinates,
    getCustomerShopById
} from "../models/customerShopModel.js";
import {
    getCustomerDeliveryLocationById
} from "../models/customerAddressModel.js";
import { isDiscoveryCoverageEnabled } from "../config/featureFlags.js";
import { getBulkShopAvailability } from "./shopAvailabilityService.js";
import {
    getValidCustomerDeliveryCoordinates
} from "../utils/customerDeliveryLocation.js";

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
    if (
        !/^[1-9]\d*$/.test(String(shopId)) ||
        !Number.isSafeInteger(Number(shopId))
    ) {
        throw createError("Invalid shop ID.");
    }

    return Number(shopId);
};

// ======================================
// GET CUSTOMER SHOPS SERVICE
// ======================================
export const getCustomerShopsService = async (filters = {}) => {
    const search = String(filters.search || "").trim();
    const city = String(filters.city || "").trim();

    const page = Number(filters.page ?? 1);
    const limit = Number(filters.limit ?? 10);

    if (search.length > 100) {
        throw createError("Search cannot exceed 100 characters.");
    }

    if (city.length > 100) {
        throw createError("City cannot exceed 100 characters.");
    }

    if (
        !Number.isInteger(page) ||
        page < 1
    ) {
        throw createError("Invalid page number.");
    }

    if (
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 50
    ) {
        throw createError("Limit must be between 1 and 50.");
    }

    if (!isDiscoveryCoverageEnabled()) {
        const result = await getCustomerShops({
            search,
            city,
            page,
            limit
        });
        const availabilityByShopId = await getBulkShopAvailability(
            result.shops
        );

        return {
            ...result,
            shops: result.shops.map((shop) => {
                const availability = availabilityByShopId.get(
                    Number(shop.shop_id)
                );
                if (!availability) {
                    throw new Error(
                        `Availability missing for shop ${shop.shop_id}.`
                    );
                }

                return {
                    ...shop,
                    open: availability.is_open
                };
            })
        };
    }

    if (
        filters.latitude !== undefined ||
        filters.longitude !== undefined
    ) {
        throw createError(
            "Use an owned saved address instead of supplied coordinates."
        );
    }

    const customerId = Number(filters.customerId);
    if (
        !Number.isSafeInteger(customerId) ||
        customerId < 1
    ) {
        throw createError("An authenticated customer is required.", 401);
    }

    if (
        !/^[1-9]\d*$/.test(String(filters.addressId)) ||
        !Number.isSafeInteger(Number(filters.addressId))
    ) {
        throw createError("A valid addressId is required.");
    }

    const address = await getCustomerDeliveryLocationById(
        customerId,
        Number(filters.addressId)
    );

    if (!address) {
        throw createError("Address not found.", 404);
    }

    const postalCode = String(address.postal_code || "").trim();
    const coordinates = getValidCustomerDeliveryCoordinates(address);
    if (!postalCode && !coordinates) {
        throw createError(
            "The saved address must have a postal code or valid coordinates."
        );
    }

    const requiresCoordinates = coordinates
        ? false
        : await customerShopDiscoveryRequiresCoordinates({
            search,
            city,
            postalCode
        });

    if (requiresCoordinates) {
        throw createError(
            "The saved address must have valid coordinates for radius coverage."
        );
    }

    const latitude = coordinates?.latitude ?? null;
    const longitude = coordinates?.longitude ?? null;

    const result = await getCustomerShopsWithCoverage({
        search,
        city,
        page,
        limit,
        postalCode,
        latitude,
        longitude
    });
    const availabilityByShopId = await getBulkShopAvailability(
        result.shops
    );

    return {
        ...result,
        shops: result.shops.map((shop) => {
            const availability = availabilityByShopId.get(
                Number(shop.shop_id)
            );
            if (!availability) {
                throw new Error(
                    `Availability missing for shop ${shop.shop_id}.`
                );
            }
            if (
                shop.coverage_match !== 0 &&
                shop.coverage_match !== 1 &&
                shop.coverage_match !== false &&
                shop.coverage_match !== true
            ) {
                throw new Error(
                    `Coverage evaluation missing for shop ${shop.shop_id}.`
                );
            }

            const active = shop.shop_status === "active";
            const serviceable =
                shop.coverage_match === true ||
                Number(shop.coverage_match) === 1;
            const open = availability.is_open;
            const acceptingOrders = Boolean(
                availability.accepting_orders
            );
            const {
                shop_status,
                coverage_match,
                ...publicShop
            } = shop;

            return {
                ...publicShop,
                active,
                coverage_evaluated: true,
                serviceable,
                open,
                accepting_orders: acceptingOrders,
                can_order_instantly:
                    active &&
                    serviceable &&
                    open === true &&
                    acceptingOrders,
                distance_meters:
                    shop.distance_meters === null ||
                    shop.distance_meters === undefined
                        ? null
                        : Number(shop.distance_meters)
            };
        })
    };
};

// ======================================
// GET CUSTOMER SHOP DETAILS SERVICE
// ======================================
export const getCustomerShopDetailsService = async (shopId) => {
    const validShopId = validateShopId(shopId);

    const shop = await getCustomerShopById(validShopId);

    if (!shop) {
        throw createError(
            "Shop not found or unavailable.",
            404
        );
    }

    return shop;
};
