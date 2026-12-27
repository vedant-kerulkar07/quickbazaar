import pool from "../config/database.js";

export const getDeliveryPartnerProfile = async (deliveryBoyId) => {
    const [rows] = await pool.execute(
        `SELECT
            u.id AS delivery_boy_id,
            u.full_name,
            u.email,
            u.phone,
            u.status,
            u.email_verified,
            u.created_at,
            u.updated_at,
            dp.vehicle_type,
            dp.vehicle_number,
            dp.driving_license_number,
            dp.profile_image,
            dp.is_available,
            dp.current_latitude,
            dp.current_longitude,
            dp.location_updated_at,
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
            END AS location_status
         FROM users u
         LEFT JOIN delivery_boy_profiles dp
            ON dp.delivery_boy_id = u.id
         WHERE u.id = ?
         AND u.role = 'delivery_boy'
         LIMIT 1`,
        [deliveryBoyId]
    );
    return rows[0] || null;
};

export const updateDeliveryPartnerProfile = async (
    deliveryBoyId,
    fields
) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [users] = await connection.execute(
            `SELECT id
             FROM users
             WHERE id = ?
             AND role = 'delivery_boy'
             FOR UPDATE`,
            [deliveryBoyId]
        );
        if (users.length === 0) {
            await connection.rollback();
            return false;
        }

        if (fields.fullName !== undefined || fields.phone !== undefined) {
            await connection.execute(
                `UPDATE users
                 SET full_name = COALESCE(?, full_name),
                     phone = COALESCE(?, phone)
                 WHERE id = ?`,
                [fields.fullName ?? null, fields.phone ?? null, deliveryBoyId]
            );
        }

        const [profiles] = await connection.execute(
            `SELECT id
             FROM delivery_boy_profiles
             WHERE delivery_boy_id = ?
             FOR UPDATE`,
            [deliveryBoyId]
        );
        if (profiles.length === 0) {
            await connection.rollback();
            return false;
        }

        const profileUpdates = [];
        const profileParams = [];
        if (fields.vehicleType !== undefined) {
            profileUpdates.push("vehicle_type = ?");
            profileParams.push(fields.vehicleType);
        }
        if (fields.vehicleNumber !== undefined) {
            profileUpdates.push("vehicle_number = ?");
            profileParams.push(fields.vehicleNumber);
        }
        if (fields.licenceNumber !== undefined) {
            profileUpdates.push("driving_license_number = ?");
            profileParams.push(fields.licenceNumber);
        }
        if (fields.profileImage !== undefined) {
            profileUpdates.push("profile_image = ?");
            profileParams.push(fields.profileImage);
        }
        if (profileUpdates.length > 0) {
            await connection.execute(
                `UPDATE delivery_boy_profiles
                 SET ${profileUpdates.join(", ")}
                 WHERE delivery_boy_id = ?`,
                [...profileParams, deliveryBoyId]
            );
        }

        await connection.commit();
        return true;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};
