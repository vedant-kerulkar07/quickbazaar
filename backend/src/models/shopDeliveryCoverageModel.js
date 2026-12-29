import pool from "../config/database.js";

const readShopDeliveryCoverage = async (executor, shopId) => {
    const [rows] = await executor.execute(
        `SELECT
            s.id AS shop_id,
            c.id AS coverage_id,
            c.coverage_mode,
            c.delivery_radius_meters,
            c.is_active,
            c.created_at,
            c.updated_at
         FROM shops s
         LEFT JOIN shop_delivery_coverage c
            ON c.shop_id = s.id
         WHERE s.id = ?
         LIMIT 1`,
        [shopId]
    );

    if (rows.length === 0) {
        return null;
    }

    const row = rows[0];
    if (!row.coverage_id) {
        return {
            shop_id: row.shop_id,
            configured: false,
            coverage: null
        };
    }

    const [postalCodes] = await executor.execute(
        `SELECT postal_code, is_active
         FROM shop_delivery_postal_codes
         WHERE shop_id = ?
         ORDER BY postal_code ASC`,
        [shopId]
    );

    return {
        shop_id: row.shop_id,
        configured: true,
        coverage: {
            coverage_mode: row.coverage_mode,
            delivery_radius_meters:
                row.delivery_radius_meters === null
                    ? null
                    : Number(row.delivery_radius_meters),
            is_active: Boolean(row.is_active),
            postal_codes: postalCodes.map((postalCode) => ({
                postal_code: postalCode.postal_code,
                is_active: Boolean(postalCode.is_active)
            })),
            created_at: row.created_at,
            updated_at: row.updated_at
        }
    };
};

const isValidCoordinate = (value, minimum, maximum) => {
    if (
        value === null ||
        value === undefined ||
        (typeof value === "string" && !value.trim())
    ) {
        return false;
    }

    const coordinate = Number(value);
    return Number.isFinite(coordinate) &&
        coordinate >= minimum &&
        coordinate <= maximum;
};

const createModelError = (code) => {
    const error = new Error(code);
    error.code = code;
    return error;
};

export const getShopDeliveryCoverage = async (shopId) => {
    return await readShopDeliveryCoverage(pool, shopId);
};

export const saveShopDeliveryCoverage = async (
    shopId,
    configuration
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [shopRows] = await connection.execute(
            `SELECT id, latitude, longitude
             FROM shops
             WHERE id = ?
             FOR UPDATE`,
            [shopId]
        );

        if (shopRows.length === 0) {
            throw createModelError("SHOP_NOT_FOUND");
        }

        const shop = shopRows[0];
        if (
            ["radius", "combined"].includes(configuration.coverage_mode) &&
            (
                !isValidCoordinate(shop.latitude, -90, 90) ||
                !isValidCoordinate(shop.longitude, -180, 180)
            )
        ) {
            throw createModelError("SHOP_LOCATION_REQUIRED");
        }

        const [coverageRows] = await connection.execute(
            `SELECT id
             FROM shop_delivery_coverage
             WHERE shop_id = ?
             LIMIT 1
             FOR UPDATE`,
            [shopId]
        );

        if (coverageRows.length > 0) {
            await connection.execute(
                `UPDATE shop_delivery_coverage
                 SET coverage_mode = ?,
                     delivery_radius_meters = ?,
                     is_active = 1
                 WHERE shop_id = ?`,
                [
                    configuration.coverage_mode,
                    configuration.delivery_radius_meters,
                    shopId
                ]
            );
        } else {
            await connection.execute(
                `INSERT INTO shop_delivery_coverage (
                    shop_id,
                    coverage_mode,
                    delivery_radius_meters,
                    is_active
                 ) VALUES (?, ?, ?, 1)`,
                [
                    shopId,
                    configuration.coverage_mode,
                    configuration.delivery_radius_meters
                ]
            );
        }

        await connection.execute(
            `DELETE FROM shop_delivery_postal_codes
             WHERE shop_id = ?`,
            [shopId]
        );

        if (configuration.postal_codes.length > 0) {
            const placeholders = configuration.postal_codes
                .map(() => "(?, ?, ?)")
                .join(", ");
            const values = configuration.postal_codes.flatMap(
                ({ postal_code, is_active }) => [
                    shopId,
                    postal_code,
                    is_active ? 1 : 0
                ]
            );

            await connection.execute(
                `INSERT INTO shop_delivery_postal_codes (
                    shop_id,
                    postal_code,
                    is_active
                 ) VALUES ${placeholders}`,
                values
            );
        }

        if (["postal", "combined"].includes(configuration.coverage_mode)) {
            const [activePostalCodes] = await connection.execute(
                `SELECT postal_code
                 FROM shop_delivery_postal_codes
                 WHERE shop_id = ?
                   AND is_active = 1
                 LIMIT 1`,
                [shopId]
            );
            if (activePostalCodes.length === 0) {
                throw createModelError("ACTIVE_POSTAL_REQUIRED");
            }
        }

        const result = await readShopDeliveryCoverage(
            connection,
            shopId
        );

        await connection.commit();
        return result;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const deactivateShopDeliveryCoverage = async (shopId) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [shopRows] = await connection.execute(
            `SELECT id
             FROM shops
             WHERE id = ?
             FOR UPDATE`,
            [shopId]
        );

        if (shopRows.length === 0) {
            throw createModelError("SHOP_NOT_FOUND");
        }

        await connection.execute(
            `SELECT id
             FROM shop_delivery_coverage
             WHERE shop_id = ?
             LIMIT 1
             FOR UPDATE`,
            [shopId]
        );

        await connection.execute(
            `UPDATE shop_delivery_coverage
             SET is_active = 0
             WHERE shop_id = ?`,
            [shopId]
        );

        const result = await readShopDeliveryCoverage(
            connection,
            shopId
        );

        await connection.commit();
        return result;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};
