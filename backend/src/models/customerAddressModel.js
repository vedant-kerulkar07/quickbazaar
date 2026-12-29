
import pool from "../config/database.js";

// ======================================
// CREATE CUSTOMER ADDRESS
// ======================================
export const createCustomerAddress = async (customerId, addressData) => {
    const {
        full_name,
        phone,
        address_type,
        address_line,
        landmark,
        city,
        state,
        postal_code,
        latitude,
        longitude,
        is_default
    } = addressData;

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // Lock customer row to serialize default-address updates
        await connection.execute(
            "SELECT id FROM users WHERE id = ? FOR UPDATE",
            [customerId]
        );

        if (is_default) {
            await connection.execute(
                `UPDATE customer_addresses
                 SET is_default = 0
                 WHERE customer_id = ?`,
                [customerId]
            );
        }

        const [result] = await connection.execute(
            `INSERT INTO customer_addresses (
                customer_id,
                full_name,
                phone,
                address_type,
                address_line,
                landmark,
                city,
                state,
                postal_code,
                latitude,
                longitude,
                is_default
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                customerId,
                full_name,
                phone,
                address_type || "home",
                address_line,
                landmark || null,
                city,
                state,
                postal_code,
                latitude ?? null,
                longitude ?? null,
                is_default ? 1 : 0
            ]
        );

        await connection.commit();

        return result.insertId;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

// ======================================
// GET ALL CUSTOMER ADDRESSES
// ======================================
export const getCustomerAddresses = async (customerId) => {
    const [rows] = await pool.execute(
        `SELECT
            id,
            customer_id,
            full_name,
            phone,
            address_type,
            address_line,
            landmark,
            city,
            state,
            postal_code,
            latitude,
            longitude,
            is_default,
            created_at,
            updated_at
         FROM customer_addresses
         WHERE customer_id = ?
         ORDER BY is_default DESC, created_at DESC`,
        [customerId]
    );

    return rows;
};

// ======================================
// GET ADDRESS BY ID
// ======================================
export const getCustomerAddressById = async (
    customerId,
    addressId
) => {
    const [rows] = await pool.execute(
        `SELECT *
         FROM customer_addresses
         WHERE customer_id = ?
         AND id = ?
         LIMIT 1`,
        [customerId, addressId]
    );

    return rows[0] || null;
};

export const getCustomerDeliveryLocationById = async (
    customerId,
    addressId
) => {
    const [rows] = await pool.execute(
        `SELECT id, postal_code, latitude, longitude
         FROM customer_addresses
         WHERE customer_id = ?
           AND id = ?
         LIMIT 1`,
        [customerId, addressId]
    );

    return rows[0] || null;
};

// ======================================
// UPDATE CUSTOMER ADDRESS
// ======================================
export const updateCustomerAddress = async (
    customerId,
    addressId,
    addressData
) => {
    const {
        full_name,
        phone,
        address_type,
        address_line,
        landmark,
        city,
        state,
        postal_code,
        latitude,
        longitude,
        is_default
    } = addressData;

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();
        await connection.execute(
            "SELECT id FROM users WHERE id = ? FOR UPDATE",
            [customerId]
        );

        const [addressRows] = await connection.execute(
            `SELECT id
             FROM customer_addresses
             WHERE customer_id = ? AND id = ?
             FOR UPDATE`,
            [customerId, addressId]
        );

        if (addressRows.length === 0) {
            await connection.rollback();
            return false;
        }

        if (is_default) {
            await connection.execute(
                `UPDATE customer_addresses
                 SET is_default = 0
                 WHERE customer_id = ? AND id != ?`,
                [customerId, addressId]
            );
        }

        await connection.execute(
            `UPDATE customer_addresses
             SET
                full_name = ?,
                phone = ?,
                address_type = ?,
                address_line = ?,
                landmark = ?,
                city = ?,
                state = ?,
                postal_code = ?,
                latitude = ?,
                longitude = ?,
                is_default = ?
             WHERE customer_id = ? AND id = ?`,
            [
                full_name,
                phone,
                address_type,
                address_line,
                landmark || null,
                city,
                state,
                postal_code,
                latitude ?? null,
                longitude ?? null,
                is_default ? 1 : 0,
                customerId,
                addressId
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
// DELETE CUSTOMER ADDRESS
// ======================================
export const deleteCustomerAddress = async (
    customerId,
    addressId
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();
        await connection.execute(
            "SELECT id FROM users WHERE id = ? FOR UPDATE",
            [customerId]
        );

        const [result] = await connection.execute(
            `DELETE FROM customer_addresses
             WHERE customer_id = ? AND id = ?`,
            [customerId, addressId]
        );

        await connection.commit();
        return result.affectedRows > 0;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

// ======================================
// SET DEFAULT CUSTOMER ADDRESS
// ======================================
export const setDefaultCustomerAddress = async (
    customerId,
    addressId
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        await connection.execute(
            "SELECT id FROM users WHERE id = ? FOR UPDATE",
            [customerId]
        );

        const [addressRows] = await connection.execute(
            `SELECT id
             FROM customer_addresses
             WHERE customer_id = ?
             AND id = ?
             FOR UPDATE`,
            [customerId, addressId]
        );

        if (addressRows.length === 0) {
            await connection.rollback();
            return false;
        }

        await connection.execute(
            `UPDATE customer_addresses
             SET is_default = 0
             WHERE customer_id = ?`,
            [customerId]
        );

        await connection.execute(
            `UPDATE customer_addresses
             SET is_default = 1
             WHERE customer_id = ?
             AND id = ?`,
            [customerId, addressId]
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
