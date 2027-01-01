
import pool from "../config/database.js";

// ======================================
// CREATE DELIVERY BOY PROFILE
// ======================================
export const createDeliveryBoyProfile = async (
    deliveryBoyId,
    profileData
) => {
    const {
        vehicle_type,
        vehicle_number,
        driving_license_number,
        profile_image
    } = profileData;

    const [users] = await pool.execute(
        `SELECT id
         FROM users
         WHERE id = ?
         AND role = 'delivery_boy'
         LIMIT 1`,
        [deliveryBoyId]
    );

    if (users.length === 0) {
        throw new Error("INVALID_DELIVERY_BOY");
    }

    const [result] = await pool.execute(
        `INSERT INTO delivery_boy_profiles (
            delivery_boy_id,
            vehicle_type,
            vehicle_number,
            driving_license_number,
            profile_image
        ) VALUES (?, ?, ?, ?, ?)`,
        [
            deliveryBoyId,
            vehicle_type || "bike",
            vehicle_number || null,
            driving_license_number || null,
            profile_image || null
        ]
    );

    return result.insertId;
};

// ======================================
// GET ALL DELIVERY BOYS
// ======================================
export const getAllDeliveryBoys = async ({
    search = "",
    status = "",
    availability = "",
    page = 1,
    limit = 10
} = {}) => {
    const offset = (page - 1) * limit;

    let whereClause = "WHERE u.role = 'delivery_boy'";
    const params = [];

    if (search) {
        whereClause += `
            AND (
                u.full_name LIKE ?
                OR u.email LIKE ?
                OR u.phone LIKE ?
            )
        `;

        const searchValue = `%${search}%`;

        params.push(
            searchValue,
            searchValue,
            searchValue
        );
    }

    if (status) {
        whereClause += " AND u.status = ?";
        params.push(status);
    }

    if (availability !== "") {
        whereClause += " AND dp.is_available = ?";
        params.push(Number(availability));
    }

    const [rows] = await pool.execute(
        `SELECT
            u.id AS delivery_boy_id,
            u.full_name,
            u.email,
            u.phone,
            u.status,
            u.email_verified,

            dp.id AS profile_id,
            dp.vehicle_type,
            dp.vehicle_number,
            dp.driving_license_number,
            dp.profile_image,
            dp.current_latitude,
            dp.current_longitude,
            dp.location_updated_at,
            dp.is_available,
            CASE
                WHEN dp.is_available = 1
                 AND dp.current_latitude BETWEEN -90 AND 90
                 AND dp.current_longitude BETWEEN -180 AND 180
                 AND dp.location_updated_at >= DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 2 MINUTE)
                 AND dp.location_updated_at <= DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 30 SECOND)
                    THEN 'live'
                WHEN dp.current_latitude BETWEEN -90 AND 90
                 AND dp.current_longitude BETWEEN -180 AND 180
                 AND dp.location_updated_at IS NOT NULL
                 AND dp.location_updated_at <= DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 30 SECOND)
                    THEN 'stale'
                ELSE 'not_available'
            END AS location_status,

            u.created_at

         FROM users u

         LEFT JOIN delivery_boy_profiles dp
            ON u.id = dp.delivery_boy_id

         ${whereClause}

         ORDER BY u.created_at DESC

         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM users u
         LEFT JOIN delivery_boy_profiles dp
            ON u.id = dp.delivery_boy_id
         ${whereClause}`,
        params
    );

    return {
        deliveryBoys: rows,
        pagination: {
            total: countRows[0].total,
            page,
            limit,
            totalPages: Math.ceil(
                countRows[0].total / limit
            )
        }
    };
};

// ======================================
// GET DELIVERY BOY DETAILS
// ======================================
export const getDeliveryBoyById = async (
    deliveryBoyId
) => {
    const [rows] = await pool.execute(
        `SELECT
            u.id AS delivery_boy_id,
            u.full_name,
            u.email,
            u.phone,
            u.status,
            u.email_verified,

            dp.id AS profile_id,
            dp.vehicle_type,
            dp.vehicle_number,
            dp.driving_license_number,
            dp.profile_image,
            dp.current_latitude,
            dp.current_longitude,
            dp.location_updated_at,
            dp.is_available,
            CASE
                WHEN dp.is_available = 1
                 AND dp.current_latitude BETWEEN -90 AND 90
                 AND dp.current_longitude BETWEEN -180 AND 180
                 AND dp.location_updated_at >= DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 2 MINUTE)
                 AND dp.location_updated_at <= DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 30 SECOND)
                    THEN 'live'
                WHEN dp.current_latitude BETWEEN -90 AND 90
                 AND dp.current_longitude BETWEEN -180 AND 180
                 AND dp.location_updated_at IS NOT NULL
                 AND dp.location_updated_at <= DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 30 SECOND)
                    THEN 'stale'
                ELSE 'not_available'
            END AS location_status,

            u.created_at,
            u.updated_at

         FROM users u

         LEFT JOIN delivery_boy_profiles dp
            ON u.id = dp.delivery_boy_id

         WHERE u.id = ?
         AND u.role = 'delivery_boy'

         LIMIT 1`,
        [deliveryBoyId]
    );

    return rows[0] || null;
};

// ======================================
// UPDATE DELIVERY BOY PROFILE
// ======================================
export const updateDeliveryBoyProfile = async (
    deliveryBoyId,
    profileData
) => {
    const {
        vehicle_type,
        vehicle_number,
        driving_license_number,
        profile_image
    } = profileData;

    const [result] = await pool.execute(
        `UPDATE delivery_boy_profiles
         SET
            vehicle_type = ?,
            vehicle_number = ?,
            driving_license_number = ?,
            profile_image = ?
         WHERE delivery_boy_id = ?`,
        [
            vehicle_type,
            vehicle_number || null,
            driving_license_number || null,
            profile_image || null,
            deliveryBoyId
        ]
    );

    return result.affectedRows > 0;
};

// ======================================
// UPDATE DELIVERY BOY AVAILABILITY
// ======================================
export const updateDeliveryBoyAvailability = async (
    deliveryBoyId,
    isAvailable
) => {
    const [result] = await pool.execute(
        `UPDATE delivery_boy_profiles
         SET is_available = ?
         WHERE delivery_boy_id = ?`,
        [isAvailable, deliveryBoyId]
    );

    return result.affectedRows > 0;
};

export const updateDeliveryBoyAvailabilityOfflineIfNoActiveDelivery = async (
    deliveryBoyId
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [profiles] = await connection.execute(
            `SELECT delivery_boy_id
             FROM delivery_boy_profiles
             WHERE delivery_boy_id = ?
             FOR UPDATE`,
            [deliveryBoyId]
        );
        if (profiles.length === 0) {
            throw new Error("DELIVERY_BOY_PROFILE_NOT_FOUND");
        }

        const [activeOrders] = await connection.execute(
            `SELECT id
             FROM shop_orders
             WHERE delivery_boy_id = ?
               AND delivery_status IN (
                    'assigned', 'accepted', 'picked_up', 'in_transit'
               )
             LIMIT 1`,
            [deliveryBoyId]
        );
        if (activeOrders.length > 0) {
            throw new Error("ACTIVE_DELIVERY_EXISTS");
        }

        await connection.execute(
            `UPDATE delivery_boy_profiles
             SET is_available = 0
             WHERE delivery_boy_id = ?`,
            [deliveryBoyId]
        );

        await connection.commit();
        return true;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const updateDeliveryBoyAvailabilityWithLocation = async (
    deliveryBoyId,
    latitude,
    longitude,
    locationTimestamp = null
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [users] = await connection.execute(
            `SELECT
                u.id,
                dp.current_latitude,
                dp.current_longitude,
                dp.location_updated_at
             FROM users u
             INNER JOIN delivery_boy_profiles dp
                ON dp.delivery_boy_id = u.id
             WHERE u.id = ?
               AND u.role = 'delivery_boy'
               AND u.status = 'active'
               AND u.email_verified = 1
             LIMIT 1
             FOR UPDATE`,
            [deliveryBoyId]
        );

        if (users.length === 0) {
            throw new Error("DELIVERY_BOY_NOT_ACTIVE");
        }

        const latestLocation = users[0].location_updated_at
            ? new Date(users[0].location_updated_at).getTime()
            : Number.NaN;
        if (
            locationTimestamp &&
            Number.isFinite(latestLocation) &&
            locationTimestamp.getTime() < latestLocation
        ) {
            const error = new Error("OUT_OF_ORDER_GPS_TIMESTAMP");
            error.code = "GPS_UPDATE_OUT_OF_ORDER";
            throw error;
        }

        const [availabilityUpdate] = await connection.execute(
            `UPDATE delivery_boy_profiles
             SET current_latitude = ?,
                 current_longitude = ?,
                 location_updated_at = COALESCE(?, CURRENT_TIMESTAMP),
                 is_available = 1
             WHERE delivery_boy_id = ?`,
            [latitude, longitude, locationTimestamp, deliveryBoyId]
        );
        if (availabilityUpdate.affectedRows === 0) {
            throw new Error("DELIVERY_BOY_PROFILE_NOT_FOUND");
        }

        const [persistedAvailabilityLocations] = await connection.execute(
            `SELECT current_latitude, current_longitude
             FROM delivery_boy_profiles
             WHERE delivery_boy_id = ?`,
            [deliveryBoyId]
        );
        if (
            persistedAvailabilityLocations.length !== 1 ||
            !Number.isFinite(Number(persistedAvailabilityLocations[0].current_latitude)) ||
            !Number.isFinite(Number(persistedAvailabilityLocations[0].current_longitude)) ||
            Math.abs(Number(persistedAvailabilityLocations[0].current_latitude) - latitude) > 0.0000005 ||
            Math.abs(Number(persistedAvailabilityLocations[0].current_longitude) - longitude) > 0.0000005
        ) {
            throw new Error("GPS_UPDATE_VERIFICATION_FAILED");
        }

        const coordinateDelta =
            Math.abs(Number(users[0].current_latitude) - latitude) +
            Math.abs(Number(users[0].current_longitude) - longitude);
        if (
            users[0].current_latitude !== null &&
            users[0].current_longitude !== null &&
            coordinateDelta < 0.00001
        ) {
            await connection.commit();
            return true;
        }

        const [activeOrders] = await connection.execute(
            `SELECT id
             FROM shop_orders
             WHERE delivery_boy_id = ?
               AND delivery_status IN (
                    'assigned', 'accepted', 'picked_up', 'in_transit'
               )
             ORDER BY id DESC
             LIMIT 1`,
            [deliveryBoyId]
        );
        await connection.execute(
            `INSERT INTO delivery_boy_location_history (
                delivery_boy_id,
                shop_order_id,
                latitude,
                longitude
             ) VALUES (?, ?, ?, ?)`,
            [
                deliveryBoyId,
                activeOrders[0]?.id || null,
                latitude,
                longitude
            ]
        );

        await connection.commit();
        return true;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

// ======================================
// UPDATE DELIVERY BOY GPS LOCATION
// AND SAVE LOCATION HISTORY
// ======================================
export const updateDeliveryBoyLocation = async (
    deliveryBoyId,
    latitude,
    longitude,
    locationTimestamp = null
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // VERIFY ACTIVE, VERIFIED AND ONLINE DELIVERY BOY
        const [users] = await connection.execute(
            `SELECT u.id, dp.is_available
             FROM users u
             INNER JOIN delivery_boy_profiles dp
                ON dp.delivery_boy_id = u.id
             WHERE u.id = ?
             AND u.role = 'delivery_boy'
             AND u.status = 'active'
             AND u.email_verified = 1
             LIMIT 1`,
            [deliveryBoyId]
        );

        if (users.length === 0) {
            throw new Error("DELIVERY_BOY_NOT_ACTIVE");
        }

        if (Number(users[0].is_available) !== 1) {
            throw new Error("DELIVERY_BOY_OFFLINE");
        }

        // Identical coordinates refresh the timestamp without duplicate history writes.
        const [latestLocations] = await connection.execute(
            `SELECT current_latitude, current_longitude, location_updated_at
             FROM delivery_boy_profiles
             WHERE delivery_boy_id = ?
             FOR UPDATE`,
            [deliveryBoyId]
        );

        if (latestLocations.length > 0) {
            const latest = latestLocations[0];
            const latestTime = latest.location_updated_at
                ? new Date(latest.location_updated_at).getTime()
                : Number.NaN;
            const reportedTime = locationTimestamp
                ? locationTimestamp.getTime()
                : Date.now();
            if (Number.isFinite(latestTime) && reportedTime < latestTime) {
                const error = new Error("OUT_OF_ORDER_GPS_TIMESTAMP");
                error.code = "GPS_UPDATE_OUT_OF_ORDER";
                throw error;
            }
            const coordinateDelta =
                Math.abs(Number(latest.current_latitude) - latitude) +
                Math.abs(Number(latest.current_longitude) - longitude);

            if (
                coordinateDelta < 0.00001 &&
                latest.current_latitude !== null &&
                latest.current_longitude !== null
            ) {
                await connection.execute(
                    `UPDATE delivery_boy_profiles
                     SET location_updated_at = COALESCE(?, CURRENT_TIMESTAMP)
                     WHERE delivery_boy_id = ?`,
                    [locationTimestamp, deliveryBoyId]
                );
                await connection.commit();
                return true;
            }
        }

        // UPDATE LATEST GPS LOCATION
        const [result] = await connection.execute(
            `UPDATE delivery_boy_profiles
             SET
                current_latitude = ?,
                current_longitude = ?,
                location_updated_at = COALESCE(?, CURRENT_TIMESTAMP)
             WHERE delivery_boy_id = ?`,
            [
                latitude,
                longitude,
                locationTimestamp,
                deliveryBoyId
            ]
        );

        if (result.affectedRows === 0) {
            throw new Error("DELIVERY_BOY_PROFILE_NOT_FOUND");
        }

        const [persistedLocations] = await connection.execute(
            `SELECT current_latitude, current_longitude
             FROM delivery_boy_profiles
             WHERE delivery_boy_id = ?`,
            [deliveryBoyId]
        );
        if (
            persistedLocations.length !== 1 ||
            (
                !Number.isFinite(Number(persistedLocations[0]?.current_latitude)) ||
                !Number.isFinite(Number(persistedLocations[0]?.current_longitude)) ||
                Math.abs(Number(persistedLocations[0]?.current_latitude) - latitude) > 0.0000005 ||
                Math.abs(Number(persistedLocations[0]?.current_longitude) - longitude) > 0.0000005
            )
        ) {
            throw new Error("GPS_UPDATE_VERIFICATION_FAILED");
        }

        // FIND CURRENT ACTIVE SHOP ORDER
        const [activeOrders] = await connection.execute(
            `SELECT id
             FROM shop_orders
             WHERE delivery_boy_id = ?
             AND delivery_status IN (
                'assigned',
                'accepted',
                'picked_up',
                'in_transit'
             )
             ORDER BY id DESC
             LIMIT 1`,
            [deliveryBoyId]
        );

        const shopOrderId = activeOrders.length > 0
            ? activeOrders[0].id
            : null;

        // SAVE GPS LOCATION WITH SHOP ORDER ID
        await connection.execute(
            `INSERT INTO delivery_boy_location_history (
                delivery_boy_id,
                shop_order_id,
                latitude,
                longitude
            ) VALUES (?, ?, ?, ?)`,
            [
                deliveryBoyId,
                shopOrderId,
                latitude,
                longitude
            ]
        );

        await connection.commit();

        return true;

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};

// ======================================
// GET PERFORMANCE OF ALL DELIVERY BOYS
// ======================================
export const getAllDeliveryBoyPerformance = async () => {
    const [rows] = await pool.execute(
        `SELECT
            u.id AS delivery_boy_id,
            u.full_name,
            u.email,
            u.phone,
            u.status,

            dp.is_available,

            COUNT(dah.id) AS total_assignments,

            COALESCE(
                SUM(
                    CASE
                        WHEN dah.assignment_status = 'delivered'
                        THEN 1 ELSE 0
                    END
                ),
                0
            ) AS total_delivered,

            COALESCE(
                SUM(
                    CASE
                        WHEN dah.assignment_status = 'failed'
                        THEN 1 ELSE 0
                    END
                ),
                0
            ) AS total_failed,

            COALESCE(
                SUM(
                    CASE
                        WHEN dah.assignment_status IN (
                            'assigned',
                            'accepted',
                            'picked_up',
                            'in_transit'
                        )
                        THEN 1 ELSE 0
                    END
                ),
                0
            ) AS active_assignments,

            COALESCE(
                ROUND(
                    100.0 *
                    SUM(
                        CASE
                            WHEN dah.assignment_status = 'delivered'
                            THEN 1 ELSE 0
                        END
                    ) /
                    NULLIF(
                        SUM(
                            CASE
                                WHEN dah.assignment_status IN (
                                    'delivered',
                                    'failed'
                                )
                                THEN 1 ELSE 0
                            END
                        ),
                        0
                    ),
                    2
                ),
                0
            ) AS delivery_success_rate,

            ROUND(
                AVG(
                    CASE
                        WHEN dah.assignment_status = 'delivered'
                        AND dah.completed_at IS NOT NULL
                        THEN TIMESTAMPDIFF(
                            MINUTE,
                            dah.assigned_at,
                            dah.completed_at
                        )
                        ELSE NULL
                    END
                ),
                2
            ) AS average_delivery_time_minutes

         FROM users u

         LEFT JOIN delivery_boy_profiles dp
            ON u.id = dp.delivery_boy_id

         LEFT JOIN delivery_assignment_history dah
            ON u.id = dah.delivery_boy_id

         WHERE u.role = 'delivery_boy'

         GROUP BY
            u.id,
            u.full_name,
            u.email,
            u.phone,
            u.status,
            dp.is_available

         ORDER BY total_delivered DESC, total_assignments DESC`
    );

    return rows;
};

// ======================================
// GET PERFORMANCE OF ONE DELIVERY BOY
// ======================================
export const getDeliveryBoyPerformanceById = async (
    deliveryBoyId
) => {
    const [rows] = await pool.execute(
        `SELECT
            u.id AS delivery_boy_id,
            u.full_name,
            u.email,
            u.phone,
            u.status,

            dp.is_available,

            COUNT(dah.id) AS total_assignments,

            COALESCE(
                SUM(
                    CASE
                        WHEN dah.assignment_status = 'delivered'
                        THEN 1 ELSE 0
                    END
                ),
                0
            ) AS total_delivered,

            COALESCE(
                SUM(
                    CASE
                        WHEN dah.assignment_status = 'failed'
                        THEN 1 ELSE 0
                    END
                ),
                0
            ) AS total_failed,

            COALESCE(
                SUM(
                    CASE
                        WHEN dah.assignment_status IN (
                            'assigned',
                            'accepted',
                            'picked_up',
                            'in_transit'
                        )
                        THEN 1 ELSE 0
                    END
                ),
                0
            ) AS active_assignments,

            COALESCE(
                ROUND(
                    100.0 *
                    SUM(
                        CASE
                            WHEN dah.assignment_status = 'delivered'
                            THEN 1 ELSE 0
                        END
                    ) /
                    NULLIF(
                        SUM(
                            CASE
                                WHEN dah.assignment_status IN (
                                    'delivered',
                                    'failed'
                                )
                                THEN 1 ELSE 0
                            END
                        ),
                        0
                    ),
                    2
                ),
                0
            ) AS delivery_success_rate,

            ROUND(
                AVG(
                    CASE
                        WHEN dah.assignment_status = 'delivered'
                        AND dah.completed_at IS NOT NULL
                        THEN TIMESTAMPDIFF(
                            MINUTE,
                            dah.assigned_at,
                            dah.completed_at
                        )
                        ELSE NULL
                    END
                ),
                2
            ) AS average_delivery_time_minutes

         FROM users u

         LEFT JOIN delivery_boy_profiles dp
            ON u.id = dp.delivery_boy_id

         LEFT JOIN delivery_assignment_history dah
            ON u.id = dah.delivery_boy_id

         WHERE u.id = ?
         AND u.role = 'delivery_boy'

         GROUP BY
            u.id,
            u.full_name,
            u.email,
            u.phone,
            u.status,
            dp.is_available

         LIMIT 1`,
        [deliveryBoyId]
    );

    return rows[0] || null;
};

// ======================================
// CREATE DELIVERY BOY ACCOUNT
// USER + PROFILE + INVITATION TOKEN
// ======================================
export const createDeliveryBoyAccount = async ({
    full_name,
    email,
    phone,
    password_hash,
    token_hash,
    expires_at,
    profileData = {}
}) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // CREATE PENDING DELIVERY BOY USER
        const [userResult] = await connection.execute(
            `INSERT INTO users (
                full_name,
                email,
                phone,
                password,
                role,
                status,
                email_verified
            ) VALUES (?, ?, ?, ?, 'delivery_boy', 'pending', 0)`,
            [
                full_name,
                email,
                phone,
                password_hash
            ]
        );

        const deliveryBoyId = userResult.insertId;

        // CREATE DELIVERY BOY PROFILE
        await connection.execute(
            `INSERT INTO delivery_boy_profiles (
                delivery_boy_id,
                vehicle_type,
                vehicle_number,
                driving_license_number,
                profile_image
            ) VALUES (?, ?, ?, ?, ?)`,
            [
                deliveryBoyId,
                profileData.vehicle_type || "bike",
                profileData.vehicle_number || null,
                profileData.driving_license_number || null,
                profileData.profile_image || null
            ]
        );

        // SAVE HASHED INVITATION TOKEN
        await connection.execute(
            `INSERT INTO email_verification_tokens (
                user_id,
                token_hash,
                expires_at
            ) VALUES (?, ?, ?)`,
            [
                deliveryBoyId,
                token_hash,
                expires_at
            ]
        );

        await connection.commit();

        return {
            delivery_boy_id: deliveryBoyId,
            full_name,
            email,
            phone,
            status: "pending",
            email_verified: 0
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};

// ======================================
// FIND EXISTING DELIVERY PARTNER CONTACT
// ======================================
export const findDeliveryBoyByContact = async (email, phone) => {
    const [rows] = await pool.execute(
        `SELECT id
         FROM users
         WHERE email = ? OR phone = ?
         LIMIT 1`,
        [email, phone]
    );

    return rows[0] || null;
};

// ======================================
// RESEND DELIVERY PARTNER INVITATION
// INVALIDATES OLD UNUSED TOKENS
// ======================================
export const resendDeliveryBoyInvitation = async ({
    deliveryBoyId,
    tokenHash,
    expiresAt
}) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [users] = await connection.execute(
            `SELECT id, full_name, email, status, email_verified
             FROM users
             WHERE id = ?
             AND role = 'delivery_boy'
             FOR UPDATE`,
            [deliveryBoyId]
        );

        if (users.length === 0) {
            throw new Error("DELIVERY_BOY_NOT_FOUND");
        }

        const user = users[0];

        if (user.status !== "pending" || user.email_verified !== 0) {
            throw new Error("DELIVERY_PARTNER_NOT_ELIGIBLE_FOR_RESEND");
        }

        const [latestTokens] = await connection.execute(
            `SELECT created_at
             FROM email_verification_tokens
             WHERE user_id = ?
             ORDER BY created_at DESC
             LIMIT 1
             FOR UPDATE`,
            [deliveryBoyId]
        );

        if (
            latestTokens.length > 0 &&
            Date.now() - new Date(latestTokens[0].created_at).getTime() < 60 * 1000
        ) {
            throw new Error("INVITATION_RESEND_COOLDOWN");
        }

        await connection.execute(
            `UPDATE email_verification_tokens
             SET used_at = NOW()
             WHERE user_id = ?
             AND used_at IS NULL`,
            [deliveryBoyId]
        );

        await connection.execute(
            `INSERT INTO email_verification_tokens (
                user_id,
                token_hash,
                expires_at
             ) VALUES (?, ?, ?)`,
            [deliveryBoyId, tokenHash, expiresAt]
        );

        await connection.commit();

        return user;

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};

export const getActiveDeliveryTracking = async () => {
    const [rows] = await pool.execute(
        `SELECT
            u.id AS delivery_boy_id,
            u.full_name,
            dp.is_available,
            CASE
                WHEN dp.current_latitude BETWEEN -90 AND 90
                 AND dp.current_longitude BETWEEN -180 AND 180
                    THEN dp.current_latitude
                ELSE NULL
            END AS current_latitude,
            CASE
                WHEN dp.current_latitude BETWEEN -90 AND 90
                 AND dp.current_longitude BETWEEN -180 AND 180
                    THEN dp.current_longitude
                ELSE NULL
            END AS current_longitude,
            dp.location_updated_at,
            CASE
                WHEN dp.is_available = 1
                 AND dp.current_latitude BETWEEN -90 AND 90
                 AND dp.current_longitude BETWEEN -180 AND 180
                 AND dp.location_updated_at >=
                    DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 2 MINUTE)
                 AND dp.location_updated_at <=
                    DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 30 SECOND)
                THEN 'live'
                WHEN dp.current_latitude BETWEEN -90 AND 90
                 AND dp.current_longitude BETWEEN -180 AND 180
                 AND dp.location_updated_at IS NOT NULL
                    THEN 'stale'
                ELSE 'not_available'
            END AS location_status,
            so.id AS shop_order_id,
            so.shop_order_number,
            so.delivery_status,
            s.id AS shop_id,
            s.shop_name,
            s.address_line AS shop_address,
            s.city AS shop_city,
            s.latitude AS shop_latitude,
            s.longitude AS shop_longitude
         FROM users u
         INNER JOIN delivery_boy_profiles dp
            ON dp.delivery_boy_id = u.id
         LEFT JOIN shop_orders so
            ON so.delivery_boy_id = u.id
            AND so.delivery_status IN (
                'assigned',
                'accepted',
                'picked_up',
                'in_transit'
            )
         LEFT JOIN shops s
            ON s.id = so.shop_id
         WHERE u.role = 'delivery_boy'
         AND u.status = 'active'
         AND u.email_verified = 1
         ORDER BY
            dp.location_updated_at DESC,
            u.full_name ASC`
    );
    return rows;
};