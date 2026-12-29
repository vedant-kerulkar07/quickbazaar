export const getValidCustomerDeliveryCoordinates = (location) => {
    if (
        location?.latitude === null ||
        location?.latitude === undefined ||
        location?.longitude === null ||
        location?.longitude === undefined ||
        (
            typeof location.latitude === "string" &&
            !location.latitude.trim()
        ) ||
        (
            typeof location.longitude === "string" &&
            !location.longitude.trim()
        )
    ) {
        return null;
    }

    const latitude = Number(location.latitude);
    const longitude = Number(location.longitude);

    if (
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180
    ) {
        return null;
    }

    return { latitude, longitude };
};
