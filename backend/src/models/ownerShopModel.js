import pool from "../config/database.js";

// ======================================
// CREATE SHOP
// ======================================
export const createShop = async (shopData, executor = pool) => {
    const {
        shop_owner_id,
        shop_name,
        slug,
        description,
        phone,
        email,
        address_line,
        city,
        state,
        postal_code,
        latitude,
        longitude
    } = shopData;

    const [result] = await executor.execute(
        `INSERT INTO shops (
            shop_owner_id,
            shop_name,
            slug,
            description,
            phone,
            email,
            address_line,
            city,
            state,
            postal_code,
            latitude,
            longitude
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            shop_owner_id,
            shop_name,
            slug,
            description,
            phone,
            email,
            address_line,
            city,
            state,
            postal_code,
            latitude,
            longitude
        ]
    );

    return result.insertId;
};

export const createAdminShop = async (shopData) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [owners] = await connection.execute(
            `SELECT id
             FROM users
             WHERE id = ?
               AND role = 'shop_owner'
               AND status = 'active'
               AND email_verified = 1
             FOR UPDATE`,
            [shopData.shop_owner_id]
        );
        if (owners.length === 0) {
            throw new Error("SHOP_OWNER_NOT_ELIGIBLE");
        }

        const shopId = await createShop(shopData, connection);
        await connection.commit();
        return shopId;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

export const updateAdminShop = async (shopId, shopData) => {
    const [result] = await pool.execute(
        `UPDATE shops
         SET
            shop_name = ?,
            slug = ?,
            description = ?,
            phone = ?,
            email = ?,
            address_line = ?,
            city = ?,
            state = ?,
            postal_code = ?,
            latitude = ?,
            longitude = ?
         WHERE id = ?`,
        [
            shopData.shop_name,
            shopData.slug,
            shopData.description,
            shopData.phone,
            shopData.email,
            shopData.address_line,
            shopData.city,
            shopData.state,
            shopData.postal_code,
            shopData.latitude,
            shopData.longitude,
            shopId
        ]
    );
    return result;
};

export const assignShopOwner = async (shopId, shopOwnerId) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [shops] = await connection.execute(
            "SELECT id FROM shops WHERE id = ? FOR UPDATE",
            [shopId]
        );
        if (shops.length === 0) {
            throw new Error("SHOP_NOT_FOUND");
        }

        const [owners] = await connection.execute(
            `SELECT id
             FROM users
             WHERE id = ?
               AND role = 'shop_owner'
               AND status = 'active'
               AND email_verified = 1
             FOR UPDATE`,
            [shopOwnerId]
        );
        if (owners.length === 0) {
            throw new Error("SHOP_OWNER_NOT_ELIGIBLE");
        }

        await connection.execute(
            "UPDATE shops SET shop_owner_id = ? WHERE id = ?",
            [shopOwnerId, shopId]
        );
        await connection.commit();
        return { shop_id: shopId, shop_owner_id: shopOwnerId };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

// ======================================
// GET SHOPS BY OWNER
// ======================================
export const getShopsByOwner = async (ownerId) => {
    const [rows] = await pool.execute(
        `SELECT *
         FROM shops
         WHERE shop_owner_id = ?
         ORDER BY created_at DESC`,
        [ownerId]
    );

    return rows;
};

// ======================================
// GET SHOP BY OWNER
// ======================================
export const getShopByOwner = async (shopId, ownerId) => {
    const [rows] = await pool.execute(
        `SELECT *
         FROM shops
         WHERE id = ?
         AND shop_owner_id = ?
         LIMIT 1`,
        [shopId, ownerId]
    );

    return rows[0] || null;
};

// ======================================
// UPDATE OWNER SHOP
// ======================================
export const updateOwnerShop = async (
    shopId,
    ownerId,
    shopData
) => {
    const {
        shop_name,
        slug,
        description,
        phone,
        email,
        address_line,
        city,
        state,
        postal_code,
        latitude,
        longitude
    } = shopData;

    const [result] = await pool.execute(
        `UPDATE shops
         SET
            shop_name = ?,
            slug = ?,
            description = ?,
            phone = ?,
            email = ?,
            address_line = ?,
            city = ?,
            state = ?,
            postal_code = ?,
            latitude = ?,
            longitude = ?
         WHERE id = ?
         AND shop_owner_id = ?`,
        [
            shop_name,
            slug,
            description,
            phone,
            email,
            address_line,
            city,
            state,
            postal_code,
            latitude,
            longitude,
            shopId,
            ownerId
        ]
    );

    return result;
};

// ======================================
// UPDATE SHOP AVAILABILITY
// ======================================
export const updateShopAvailability = async (
    shopId,
    ownerId,
    availabilityData
) => {
    const {
        availability_mode,
        accepting_orders,
        temporary_closed_until,
        temporary_close_reason
    } = availabilityData;

    const [result] = await pool.execute(
        `UPDATE shops
         SET
            availability_mode = ?,
            accepting_orders = ?,
            temporary_closed_until = ?,
            temporary_close_reason = ?
         WHERE id = ?
         AND shop_owner_id = ?`,
        [
            availability_mode,
            accepting_orders,
            temporary_closed_until,
            temporary_close_reason,
            shopId,
            ownerId
        ]
    );

    return result;
};

// ======================================
// GET SHOP DELIVERY SLOTS
// ======================================
export const getShopDeliverySlots = async (
    shopId,
    ownerId,
    slotDate = null
) => {
    let sql = `
        SELECT
            ds.id,
            ds.shop_id,
            ds.slot_date,
            ds.start_time,
            ds.end_time,
            ds.max_orders,
            ds.booked_orders,
            ds.status,
            GREATEST(
                ds.max_orders - ds.booked_orders,
                0
            ) AS available_orders
        FROM delivery_slots ds
        INNER JOIN shops s ON s.id = ds.shop_id
        WHERE ds.shop_id = ?
        AND s.shop_owner_id = ?
    `;

    const params = [shopId, ownerId];

    if (slotDate) {
        sql += ` AND ds.slot_date = ?`;
        params.push(slotDate);
    }

    sql += `
        ORDER BY ds.slot_date ASC, ds.start_time ASC
    `;

    const [rows] = await pool.execute(sql, params);

    return rows;
};

// ======================================
// GET SINGLE DELIVERY SLOT
// ======================================
export const getShopDeliverySlotById = async (
    slotId,
    shopId,
    ownerId
) => {
    const [rows] = await pool.execute(
        `SELECT ds.*
         FROM delivery_slots ds
         INNER JOIN shops s ON s.id = ds.shop_id
         WHERE ds.id = ?
         AND ds.shop_id = ?
         AND s.shop_owner_id = ?`,
        [slotId, shopId, ownerId]
    );

    return rows[0] || null;
};

// ======================================
// CREATE DELIVERY SLOT
// ======================================
export const createShopDeliverySlot = async (
    shopId,
    ownerId,
    slotData
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [shops] = await connection.execute(
            `SELECT id
             FROM shops
             WHERE id = ?
             AND shop_owner_id = ?
             FOR UPDATE`,
            [shopId, ownerId]
        );

        if (shops.length === 0) {
            throw new Error("SHOP_NOT_FOUND");
        }

        const [overlappingSlots] = await connection.execute(
            `SELECT id
             FROM delivery_slots
             WHERE shop_id = ?
             AND slot_date = ?
             AND start_time < ?
             AND end_time > ?
             LIMIT 1
             FOR UPDATE`,
            [
                shopId,
                slotData.slot_date,
                slotData.end_time,
                slotData.start_time
            ]
        );

        if (overlappingSlots.length > 0) {
            throw new Error("SLOT_TIME_OVERLAP");
        }

        const [result] = await connection.execute(
            `INSERT INTO delivery_slots (
                shop_id,
                slot_date,
                start_time,
                end_time,
                max_orders,
                booked_orders,
                status
            )
            VALUES (?, ?, ?, ?, ?, 0, 'active')`,
            [
                shopId,
                slotData.slot_date,
                slotData.start_time,
                slotData.end_time,
                slotData.max_orders
            ]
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

// ======================================
// UPDATE DELIVERY SLOT
// ======================================
export const updateShopDeliverySlot = async (
    slotId,
    shopId,
    ownerId,
    slotData
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [shops] = await connection.execute(
            `SELECT id
             FROM shops
             WHERE id = ?
             AND shop_owner_id = ?
             FOR UPDATE`,
            [shopId, ownerId]
        );

        if (shops.length === 0) {
            throw new Error("SHOP_NOT_FOUND");
        }

        const [slots] = await connection.execute(
            `SELECT
                id,
                DATE_FORMAT(slot_date, '%Y-%m-%d') AS slot_date,
                TIME_FORMAT(start_time, '%H:%i:%s') AS start_time,
                TIME_FORMAT(end_time, '%H:%i:%s') AS end_time,
                max_orders,
                booked_orders
             FROM delivery_slots
             WHERE id = ?
             AND shop_id = ?
             FOR UPDATE`,
            [slotId, shopId]
        );

        if (slots.length === 0) {
            throw new Error("SLOT_NOT_FOUND");
        }

        const slot = slots[0];

        if (
            Number(slot.booked_orders) > 0 &&
            (
                slot.slot_date !== slotData.slot_date ||
                slot.start_time !== slotData.start_time ||
                slot.end_time !== slotData.end_time
            )
        ) {
            throw new Error("SLOT_HAS_BOOKINGS");
        }

        if (
            Number(slotData.max_orders) <
            Number(slot.booked_orders)
        ) {
            throw new Error("CAPACITY_BELOW_BOOKINGS");
        }

        const [overlappingSlots] = await connection.execute(
            `SELECT id
             FROM delivery_slots
             WHERE shop_id = ?
             AND slot_date = ?
             AND id != ?
             AND start_time < ?
             AND end_time > ?
             LIMIT 1
             FOR UPDATE`,
            [
                shopId,
                slotData.slot_date,
                slotId,
                slotData.end_time,
                slotData.start_time
            ]
        );

        if (overlappingSlots.length > 0) {
            throw new Error("SLOT_TIME_OVERLAP");
        }

        const [result] = await connection.execute(
            `UPDATE delivery_slots
             SET
                slot_date = ?,
                start_time = ?,
                end_time = ?,
                max_orders = ?
             WHERE id = ?
             AND shop_id = ?`,
            [
                slotData.slot_date,
                slotData.start_time,
                slotData.end_time,
                slotData.max_orders,
                slotId,
                shopId
            ]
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

// ======================================
// UPDATE DELIVERY SLOT STATUS
// ======================================
export const updateShopDeliverySlotStatus = async (
    slotId,
    shopId,
    ownerId,
    status
) => {
    if (!["active", "inactive"].includes(status)) {
        throw new Error("INVALID_SLOT_STATUS");
    }

    const [result] = await pool.execute(
        `UPDATE delivery_slots ds
         INNER JOIN shops s ON s.id = ds.shop_id
         SET ds.status = ?
         WHERE ds.id = ?
         AND ds.shop_id = ?
         AND s.shop_owner_id = ?`,
        [status, slotId, shopId, ownerId]
    );

    return result;
};

// ======================================
// DELETE DELIVERY SLOT
// ======================================
export const deleteShopDeliverySlot = async (
    slotId,
    shopId,
    ownerId
) => {
    const [result] = await pool.execute(
        `DELETE ds
         FROM delivery_slots ds
         INNER JOIN shops s ON s.id = ds.shop_id
         WHERE ds.id = ?
         AND ds.shop_id = ?
         AND s.shop_owner_id = ?
         AND ds.booked_orders = 0`,
        [slotId, shopId, ownerId]
    );

    return result;
};

// ======================================
// GET SHOP BUSINESS HOURS
// ======================================
export const getShopBusinessHours = async (shopId, ownerId) => {
    const [rows] = await pool.execute(
        `SELECT
            business_hours.id,
            business_hours.shop_id,
            business_hours.day_of_week,
            business_hours.opening_time,
            business_hours.closing_time,
            business_hours.is_closed
         FROM shop_business_hours AS business_hours
         INNER JOIN shops
            ON shops.id = business_hours.shop_id
         WHERE business_hours.shop_id = ?
           AND shops.shop_owner_id = ?
         ORDER BY FIELD(
            business_hours.day_of_week,
            'monday',
            'tuesday',
            'wednesday',
            'thursday',
            'friday',
            'saturday',
            'sunday'
         )`,
        [shopId, ownerId]
    );

    return rows;
};

// ======================================
// SAVE SHOP BUSINESS HOURS
// ======================================
export const saveShopBusinessHours = async (
    shopId,
    ownerId,
    hours
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // Verify shop ownership and lock the shop row.
        const [shops] = await connection.execute(
            `SELECT id
             FROM shops
             WHERE id = ?
               AND shop_owner_id = ?
             FOR UPDATE`,
            [shopId, ownerId]
        );

        if (shops.length === 0) {
            throw new Error("Shop not found or access denied.");
        }

        // Insert or update all seven days.
        for (const item of hours) {
            await connection.execute(
                `INSERT INTO shop_business_hours (
                    shop_id,
                    day_of_week,
                    opening_time,
                    closing_time,
                    is_closed
                )
                VALUES (?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    opening_time = VALUES(opening_time),
                    closing_time = VALUES(closing_time),
                    is_closed = VALUES(is_closed)`,
                [
                    shopId,
                    item.day_of_week,
                    item.opening_time,
                    item.closing_time,
                    item.is_closed ? 1 : 0
                ]
            );
        }

        await connection.commit();

        return await getShopBusinessHours(shopId, ownerId);

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};

// ======================================
// GET ALL SHOP HOLIDAYS
// ======================================
export const getShopHolidays = async (shopId, ownerId) => {
    const [rows] = await pool.execute(
        `SELECT
            h.id,
            h.shop_id,
            h.start_date,
            h.end_date,
            h.reason,
            h.is_active,
            h.created_at
         FROM shop_holidays h
         INNER JOIN shops s ON s.id = h.shop_id
         WHERE h.shop_id = ?
           AND s.shop_owner_id = ?
         ORDER BY h.start_date ASC`,
        [shopId, ownerId]
    );

    return rows;
};

// ======================================
// GET SINGLE SHOP HOLIDAY
// ======================================
export const getShopHolidayById = async (
    holidayId,
    shopId,
    ownerId
) => {
    const [rows] = await pool.execute(
        `SELECT
            h.id,
            h.shop_id,
            h.start_date,
            h.end_date,
            h.reason,
            h.is_active,
            h.created_at
         FROM shop_holidays h
         INNER JOIN shops s ON s.id = h.shop_id
         WHERE h.id = ?
           AND h.shop_id = ?
           AND s.shop_owner_id = ?
         LIMIT 1`,
        [holidayId, shopId, ownerId]
    );

    return rows[0] || null;
};

// ======================================
// CREATE SHOP HOLIDAY
// ======================================
export const createShopHoliday = async (
    shopId,
    ownerId,
    holidayData
) => {
    const {
        start_date,
        end_date,
        reason
    } = holidayData;

    const [result] = await pool.execute(
        `INSERT INTO shop_holidays (
            shop_id,
            start_date,
            end_date,
            reason,
            is_active
        )
        SELECT ?, ?, ?, ?, 1
        FROM shops
        WHERE id = ?
          AND shop_owner_id = ?`,
        [
            shopId,
            start_date,
            end_date,
            reason,
            shopId,
            ownerId
        ]
    );

    return result;
};

// ======================================
// UPDATE SHOP HOLIDAY
// ======================================
export const updateShopHoliday = async (
    holidayId,
    shopId,
    ownerId,
    holidayData
) => {
    const {
        start_date,
        end_date,
        reason
    } = holidayData;

    const [result] = await pool.execute(
        `UPDATE shop_holidays h
         INNER JOIN shops s ON s.id = h.shop_id
         SET
            h.start_date = ?,
            h.end_date = ?,
            h.reason = ?
         WHERE h.id = ?
           AND h.shop_id = ?
           AND s.shop_owner_id = ?`,
        [
            start_date,
            end_date,
            reason,
            holidayId,
            shopId,
            ownerId
        ]
    );

    return result;
};

// ======================================
// UPDATE SHOP HOLIDAY STATUS
// ======================================
export const updateShopHolidayStatus = async (
    holidayId,
    shopId,
    ownerId,
    isActive
) => {
    const [result] = await pool.execute(
        `UPDATE shop_holidays h
         INNER JOIN shops s ON s.id = h.shop_id
         SET h.is_active = ?
         WHERE h.id = ?
           AND h.shop_id = ?
           AND s.shop_owner_id = ?`,
        [
            isActive ? 1 : 0,
            holidayId,
            shopId,
            ownerId
        ]
    );

    return result;
};

// ======================================
// DELETE SHOP HOLIDAY
// ======================================
export const deleteShopHoliday = async (
    holidayId,
    shopId,
    ownerId
) => {
    const [result] = await pool.execute(
        `DELETE h
         FROM shop_holidays h
         INNER JOIN shops s ON s.id = h.shop_id
         WHERE h.id = ?
           AND h.shop_id = ?
           AND s.shop_owner_id = ?`,
        [
            holidayId,
            shopId,
            ownerId
        ]
    );

    return result;
};