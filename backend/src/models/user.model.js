import pool from "../config/database.js";

// ==============================
// FIND USER BY EMAIL
// ==============================
export const findUserByEmail = async (email) => {
    const [rows] = await pool.execute(
        `SELECT
            id AS user_id,
            full_name,
            email,
            phone,
            password AS password_hash,
            role,
            status,
            email_verified,
            created_at,
            updated_at
         FROM users
         WHERE email = ?`,
        [email]
    );

    return rows[0];
};


// ==============================
// CREATE NEW USER
// ==============================
export const createUser = async (
    full_name,
    email,
    phone,
    password_hash
) => {
    const [result] = await pool.execute(
        `INSERT INTO users
        (full_name, email, phone, password)
        VALUES (?, ?, ?, ?)`,
        [full_name, email, phone, password_hash]
    );

    return result.insertId;
};


// ==============================
// FIND USER BY ID
// ==============================
export const findUserById = async (user_id) => {
    const [rows] = await pool.execute(
        `SELECT
            id AS user_id,
            full_name,
            email,
            phone,
            role,
            status,
            email_verified,
            created_at,
            updated_at
         FROM users
         WHERE id = ?`,
        [user_id]
    );

    return rows[0];
};


// ==============================
// UPDATE USER PROFILE
// ==============================
export const updateUserProfile = async (
    user_id,
    full_name,
    email,
    phone
) => {
    const [result] = await pool.execute(
        `UPDATE users
         SET full_name = ?,
             email = ?,
             phone = ?
         WHERE id = ?`,
        [full_name, email, phone, user_id]
    );

    return result.affectedRows;
};


// ==============================
// FIND USER WITH PASSWORD HASH
// ==============================
export const findUserByIdWithPassword = async (user_id) => {
    const [rows] = await pool.execute(
        `SELECT
            id AS user_id,
            password AS password_hash,
            status
         FROM users
         WHERE id = ?`,
        [user_id]
    );

    return rows[0];
};


// ==============================
// UPDATE USER PASSWORD
// ==============================
export const updateUserPassword = async (
    user_id,
    password_hash
) => {
    const [result] = await pool.execute(
        `UPDATE users
         SET password = ?
         WHERE id = ?`,
        [password_hash, user_id]
    );

    return result.affectedRows;
};


// ==============================
// FIND ACTIVE USER BY EMAIL
// FOR FORGOT PASSWORD
// ==============================
export const findActiveUserByEmail = async (email) => {
    const [rows] = await pool.execute(
        `SELECT
            id,
            full_name,
            email,
            status
         FROM users
         WHERE email = ?
         AND status = 'active'`,
        [email]
    );

    return rows[0];
};


// ==============================
// CREATE PASSWORD RESET TOKEN
// ==============================
export const createPasswordResetToken = async (
    userId,
    tokenHash,
    expiresAt
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        await connection.execute(
            `UPDATE password_reset_tokens
             SET used_at = NOW()
             WHERE user_id = ?
               AND used_at IS NULL`,
            [userId]
        );

        const [result] = await connection.execute(
            `INSERT INTO password_reset_tokens
            (user_id, token_hash, expires_at)
            VALUES (?, ?, ?)`,
            [userId, tokenHash, expiresAt]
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


// ==============================
// FIND VALID PASSWORD RESET TOKEN
// ==============================
export const findPasswordResetToken = async (tokenHash) => {
    const [rows] = await pool.execute(
        `SELECT
            token_id,
            user_id,
            expires_at,
            used_at
         FROM password_reset_tokens
         WHERE token_hash = ?
         AND used_at IS NULL
         AND expires_at > NOW()`,
        [tokenHash]
    );

    return rows[0];
};


// ==============================
// RESET PASSWORD USING TOKEN
// ==============================
export const resetPasswordWithToken = async (
    tokenHash,
    newPasswordHash
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [tokens] = await connection.execute(
            `SELECT token_id, user_id
             FROM password_reset_tokens
             WHERE token_hash = ?
             AND used_at IS NULL
             AND expires_at > NOW()
             FOR UPDATE`,
            [tokenHash]
        );

        if (tokens.length === 0) {
            await connection.rollback();
            return false;
        }

        const token = tokens[0];

        const [passwordResult] = await connection.execute(
            `UPDATE users
             SET password = ?
             WHERE id = ?`,
            [newPasswordHash, token.user_id]
        );

        if (passwordResult.affectedRows === 0) {
            await connection.rollback();
            return false;
        }

        await connection.execute(
            `UPDATE password_reset_tokens
             SET used_at = NOW()
             WHERE token_id = ?`,
            [token.token_id]
        );

        await connection.execute(
            `UPDATE password_reset_tokens
             SET used_at = NOW()
             WHERE user_id = ?
             AND used_at IS NULL`,
            [token.user_id]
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


// ==============================
// FIND USER BY ID FOR EMAIL VERIFICATION
// ==============================
export const findUserForEmailVerification = async (userId) => {
    const [rows] = await pool.execute(
        `SELECT id, full_name, email, email_verified
         FROM users
         WHERE id = ?`,
        [userId]
    );

    return rows[0];
};


// ==============================
// CREATE EMAIL VERIFICATION TOKEN
// ==============================
export const createEmailVerificationToken = async (
    userId,
    tokenHash,
    expiresAt
) => {
    const [result] = await pool.execute(
        `INSERT INTO email_verification_tokens
        (user_id, token_hash, expires_at)
        VALUES (?, ?, ?)`,
        [userId, tokenHash, expiresAt]
    );

    return result.insertId;
};


// ==============================
// FIND VALID EMAIL VERIFICATION TOKEN
// ==============================
export const findEmailVerificationToken = async (tokenHash) => {
    const [rows] = await pool.execute(
        `SELECT token_id, user_id
         FROM email_verification_tokens
         WHERE token_hash = ?
         AND used_at IS NULL
         AND expires_at > NOW()`,
        [tokenHash]
    );

    return rows[0];
};


// ==============================
// VERIFY EMAIL USING TOKEN
// EXCLUDES DELIVERY PARTNERS
// ==============================
export const verifyEmailWithToken = async (tokenHash) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [tokens] = await connection.execute(
            `SELECT token_id, user_id
             FROM email_verification_tokens
             WHERE token_hash = ?
             AND used_at IS NULL
             AND expires_at > NOW()
             FOR UPDATE`,
            [tokenHash]
        );

        if (tokens.length === 0) {
            await connection.rollback();
            return false;
        }

        const token = tokens[0];

        // Invited roles must use their role-specific password setup flow.
        const [users] = await connection.execute(
            `SELECT id
             FROM users
             WHERE id = ?
             AND role = 'customer'
             FOR UPDATE`,
            [token.user_id]
        );

        if (users.length === 0) {
            await connection.rollback();
            return false;
        }

        await connection.execute(
            `UPDATE users
             SET email_verified = 1
             WHERE id = ?`,
            [token.user_id]
        );

        await connection.execute(
            `UPDATE email_verification_tokens
             SET used_at = NOW()
             WHERE user_id = ?
             AND used_at IS NULL`,
            [token.user_id]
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


// ==============================
// INVALIDATE EMAIL VERIFICATION TOKENS
// ==============================
export const invalidateEmailVerificationTokens = async (userId) => {
    const [result] = await pool.execute(
        `UPDATE email_verification_tokens
         SET used_at = NOW()
         WHERE user_id = ?
         AND used_at IS NULL`,
        [userId]
    );

    return result.affectedRows;
};


// ======================================
// COMPLETE DELIVERY PARTNER REGISTRATION
// VERIFY EMAIL + SET PASSWORD
// ======================================
export const setupDeliveryBoyPassword = async (
    tokenHash,
    passwordHash
) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // Find and lock the invitation token.
        const [tokens] = await connection.execute(
            `SELECT
                token_id,
                user_id
             FROM email_verification_tokens
             WHERE token_hash = ?
             AND used_at IS NULL
             AND expires_at > NOW()
             LIMIT 1
             FOR UPDATE`,
            [tokenHash]
        );

        if (tokens.length === 0) {
            throw new Error("INVALID_OR_EXPIRED_INVITATION");
        }

        const userId = tokens[0].user_id;

        // Confirm this is a pending, unverified Delivery Partner.
        const [users] = await connection.execute(
            `SELECT id
             FROM users
             WHERE id = ?
             AND role = 'delivery_boy'
             AND status = 'pending'
             AND email_verified = 0
             LIMIT 1
             FOR UPDATE`,
            [userId]
        );

        if (users.length === 0) {
            throw new Error("INVALID_DELIVERY_PARTNER_ACCOUNT");
        }

        // Save password and verify email.
        await connection.execute(
            `UPDATE users
             SET
                password = ?,
                email_verified = 1
             WHERE id = ?`,
            [passwordHash, userId]
        );

        // Consume all unused invitation tokens.
        await connection.execute(
            `UPDATE email_verification_tokens
             SET used_at = NOW()
             WHERE user_id = ?
             AND used_at IS NULL`,
            [userId]
        );

        await connection.commit();

        return {
            user_id: userId,
            email_verified: true
        };
    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};

// ======================================
// COMPLETE SHOP OWNER INVITATION
// VERIFY EMAIL + SET PASSWORD
// ======================================
export const setupShopOwnerPassword = async (tokenHash, passwordHash) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [tokens] = await connection.execute(
            `SELECT token_id, user_id
             FROM email_verification_tokens
             WHERE token_hash = ?
             AND used_at IS NULL
             AND expires_at > NOW()
             LIMIT 1
             FOR UPDATE`,
            [tokenHash]
        );
        if (tokens.length === 0) {
            throw new Error("INVALID_OR_EXPIRED_INVITATION");
        }
        const userId = tokens[0].user_id;
        const [users] = await connection.execute(
            `SELECT id
             FROM users
             WHERE id = ?
             AND role = 'shop_owner'
             AND status = 'pending'
             AND email_verified = 0
             LIMIT 1
             FOR UPDATE`,
            [userId]
        );
        if (users.length === 0) {
            throw new Error("INVALID_SHOP_OWNER_ACCOUNT");
        }
        await connection.execute(
            `UPDATE users
             SET password = ?, email_verified = 1
             WHERE id = ?`,
            [passwordHash, userId]
        );
        await connection.execute(
            `UPDATE email_verification_tokens
             SET used_at = NOW()
             WHERE user_id = ? AND used_at IS NULL`,
            [userId]
        );
        await connection.commit();
        return { user_id: userId, email_verified: true };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

// ======================================
// APPROVE SHOP OWNER ACCOUNT
// ======================================
export const approveShopOwnerAccount = async (shopOwnerId) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [users] = await connection.execute(
            `SELECT id
             FROM users
             WHERE id = ?
             AND role = 'shop_owner'
             AND status = 'pending'
             AND email_verified = 1
             FOR UPDATE`,
            [shopOwnerId]
        );
        if (users.length === 0) {
            throw new Error("SHOP_OWNER_NOT_READY_FOR_APPROVAL");
        }
        const [result] = await connection.execute(
            `UPDATE users
             SET status = 'active'
             WHERE id = ?
             AND role = 'shop_owner'
             AND status = 'pending'
             AND email_verified = 1`,
            [shopOwnerId]
        );
        if (result.affectedRows === 0) {
            throw new Error("SHOP_OWNER_APPROVAL_FAILED");
        }
        await connection.commit();
        return { shop_owner_id: shopOwnerId, status: "active" };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};


// ======================================
// APPROVE DELIVERY PARTNER ACCOUNT
// ADMIN
// ======================================
export const approveDeliveryBoyAccount = async (deliveryBoyId) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // Only verified Delivery Partners awaiting approval qualify.
        const [users] = await connection.execute(
            `SELECT id
             FROM users
             WHERE id = ?
             AND role = 'delivery_boy'
             AND status = 'pending'
             AND email_verified = 1
             FOR UPDATE`,
            [deliveryBoyId]
        );

        if (users.length === 0) {
            throw new Error(
                "DELIVERY_PARTNER_NOT_READY_FOR_APPROVAL"
            );
        }

        // Activate the Delivery Partner account.
        const [result] = await connection.execute(
            `UPDATE users
             SET status = 'active'
             WHERE id = ?
             AND role = 'delivery_boy'
             AND status = 'pending'
             AND email_verified = 1`,
            [deliveryBoyId]
        );

        if (result.affectedRows === 0) {
            throw new Error("DELIVERY_PARTNER_APPROVAL_FAILED");
        }

        await connection.commit();

        return {
            delivery_boy_id: deliveryBoyId,
            status: "active"
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};