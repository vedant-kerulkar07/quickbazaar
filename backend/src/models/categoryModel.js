
import pool from "../config/database.js";

// ======================================
// CREATE CATEGORY
// ======================================
export const createCategory = async (
    categoryName,
    slug,
    description
) => {
    const [result] = await pool.execute(
        `INSERT INTO categories
        (category_name, slug, description)
        VALUES (?, ?, ?)`,
        [categoryName, slug, description]
    );

    return result.insertId;
};

// ======================================
// GET ALL CATEGORIES
// ======================================
export const getAllCategories = async (search = "", status = "") => {
    let query = `
        SELECT *
        FROM categories
        WHERE 1 = 1
    `;

    const values = [];

    if (search) {
        query += `
            AND (
                category_name LIKE ?
                OR slug LIKE ?
            )
        `;

        const searchValue = `%${search}%`;
        values.push(searchValue, searchValue);
    }

    if (status) {
        query += " AND status = ?";
        values.push(status);
    }

    query += " ORDER BY created_at DESC";

    const [rows] = await pool.execute(query, values);

    return rows;
};

// ======================================
// GET CATEGORY BY ID
// ======================================
export const getCategoryById = async (id) => {
    const [rows] = await pool.execute(
        "SELECT * FROM categories WHERE id = ?",
        [id]
    );

    return rows[0] || null;
};

// ======================================
// UPDATE CATEGORY
// ======================================
export const updateCategory = async (
    id,
    categoryName,
    slug,
    description
) => {
    const [result] = await pool.execute(
        `UPDATE categories
        SET category_name = ?,
            slug = ?,
            description = ?
        WHERE id = ?`,
        [categoryName, slug, description, id]
    );

    return result;
};

// ======================================
// UPDATE CATEGORY STATUS
// ======================================
export const updateCategoryStatus = async (id, status) => {
    const [result] = await pool.execute(
        "UPDATE categories SET status = ? WHERE id = ?",
        [status, id]
    );

    return result;
};

// ======================================
// CHECK CATEGORY PRODUCTS
// ======================================
export const hasProductsForCategory = async (id) => {
    const [rows] = await pool.execute(
        "SELECT 1 FROM products WHERE category_id = ? LIMIT 1",
        [id]
    );

    return rows.length > 0;
};

// ======================================
// DELETE CATEGORY
// ======================================
export const deleteCategory = async (id) => {
    const [result] = await pool.execute(
        "DELETE FROM categories WHERE id = ?",
        [id]
    );

    return result;
};
