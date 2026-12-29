export const buildShopCoveragePredicate = ({
    postalCode,
    latitude,
    longitude,
    coverageAlias = "c",
    shopAlias = "s",
    postalAlias = "postal_match"
}) => {
    const hasCoordinates =
        Number.isFinite(latitude) &&
        Number.isFinite(longitude);
    const postalMatch = `EXISTS (
        SELECT 1
        FROM shop_delivery_postal_codes ${postalAlias}
        WHERE ${postalAlias}.shop_id = ${shopAlias}.id
          AND ${postalAlias}.postal_code = ?
          AND ${postalAlias}.is_active = 1
    )`;
    const radiusMatch = hasCoordinates
        ? `CASE
                WHEN ${shopAlias}.latitude BETWEEN -90 AND 90
                 AND ${shopAlias}.longitude BETWEEN -180 AND 180
                THEN ST_Distance_Sphere(
                    POINT(${shopAlias}.longitude, ${shopAlias}.latitude),
                    POINT(?, ?)
                )
                ELSE NULL
            END <= ${coverageAlias}.delivery_radius_meters`
        : "0 = 1";
    const values = [postalCode];

    if (hasCoordinates) {
        values.push(longitude, latitude);
    }

    values.push(postalCode);
    if (hasCoordinates) {
        values.push(longitude, latitude);
    }

    return {
        sql: `(
            (${coverageAlias}.coverage_mode = 'postal' AND ${postalMatch})
            OR (${coverageAlias}.coverage_mode = 'radius' AND ${radiusMatch})
            OR (
                ${coverageAlias}.coverage_mode = 'combined'
                AND ${postalMatch}
                AND ${radiusMatch}
            )
        )`,
        values
    };
};
