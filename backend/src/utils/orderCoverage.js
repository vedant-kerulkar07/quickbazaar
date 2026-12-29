import { getValidCustomerDeliveryCoordinates } from "./customerDeliveryLocation.js";

const isNonEmpty = (value) =>
    typeof value === "string" && value.trim().length > 0;
const isDatabaseBooleanTrue = (value) =>
    value === true || Number(value) === 1;

export const lockOwnedDeliveryAddress = async (
    executor,
    customerId,
    addressId
) => {
    const [rows] = await executor.execute(
        `SELECT
            id,
            full_name,
            phone,
            address_line,
            landmark,
            city,
            state,
            postal_code,
            latitude,
            longitude
         FROM customer_addresses
         WHERE customer_id = ?
           AND id = ?
         LIMIT 1
         FOR UPDATE`,
        [customerId, addressId]
    );
    const address = rows[0];

    if (!address) {
        throw new Error("ADDRESS_NOT_FOUND");
    }

    if (
        !isNonEmpty(address.full_name) ||
        !isNonEmpty(address.phone) ||
        !isNonEmpty(address.address_line) ||
        !isNonEmpty(address.city) ||
        !isNonEmpty(address.state) ||
        !isNonEmpty(address.postal_code)
    ) {
        throw new Error("ADDRESS_INVALID");
    }

    const coordinates = getValidCustomerDeliveryCoordinates(address);
    if (coordinates) {
        address.latitude = coordinates.latitude;
        address.longitude = coordinates.longitude;
    }

    return { address, coordinates };
};

export const lockAndValidateShopCoverage = async (
    executor,
    shop,
    address,
    coordinates
) => {
    const [coverageRows] = await executor.execute(
        `SELECT
            id,
            coverage_mode,
            delivery_radius_meters,
            is_active
         FROM shop_delivery_coverage
         WHERE shop_id = ?
         LIMIT 1
         FOR UPDATE`,
        [shop.id]
    );
    const coverage = coverageRows[0];

    if (!coverage) {
        throw new Error("SHOP_COVERAGE_UNCONFIGURED");
    }
    if (!isDatabaseBooleanTrue(coverage.is_active)) {
        throw new Error("SHOP_COVERAGE_INACTIVE");
    }

    let postalMatches = false;
    if (coverage.coverage_mode === "postal" ||
        coverage.coverage_mode === "combined") {
        const [postalRows] = await executor.execute(
            `SELECT postal_code, is_active
             FROM shop_delivery_postal_codes
             WHERE shop_id = ?
             ORDER BY postal_code
             FOR UPDATE`,
            [shop.id]
        );
        postalMatches = postalRows.some((row) =>
            isDatabaseBooleanTrue(row.is_active) &&
            row.postal_code === address.postal_code
        );
    }

    if (
        (coverage.coverage_mode === "postal" ||
            coverage.coverage_mode === "combined") &&
        !postalMatches
    ) {
        throw new Error("SHOP_NOT_SERVICEABLE");
    }

    if (
        coverage.coverage_mode === "radius" ||
        coverage.coverage_mode === "combined"
    ) {
        const shopCoordinates =
            getValidCustomerDeliveryCoordinates(shop);
        if (!coordinates || !shopCoordinates) {
            throw new Error("SHOP_COVERAGE_LOCATION_MISSING");
        }

        const [distanceRows] = await executor.execute(
            `SELECT ST_Distance_Sphere(
                POINT(?, ?),
                POINT(?, ?)
             ) AS distance_meters`,
            [
                shopCoordinates.longitude,
                shopCoordinates.latitude,
                coordinates.longitude,
                coordinates.latitude
            ]
        );
        const distanceMeters = Number(distanceRows[0]?.distance_meters);
        if (
            !Number.isFinite(distanceMeters) ||
            distanceMeters > Number(coverage.delivery_radius_meters)
        ) {
            throw new Error("SHOP_NOT_SERVICEABLE");
        }
    }

    return true;
};
