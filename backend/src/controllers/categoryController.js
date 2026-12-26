
import slugify from "slugify";

import {
    createCategory,
    getAllCategories,
    getCategoryById,
    updateCategory,
    updateCategoryStatus,
    hasProductsForCategory,
    deleteCategory
} from "../models/categoryModel.js";

const generateSlug = (name) => {
    return slugify(name, {
        lower: true,
        strict: true
    });
};

// ======================================
// CREATE CATEGORY
// ======================================
export const addCategory = async (req, res) => {
    try {
        const { category_name, description = "" } = req.body;

        if (!category_name || !category_name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Category name is required"
            });
        }

        const slug = generateSlug(category_name.trim());

        if (!slug) {
            return res.status(400).json({
                success: false,
                message: "Invalid category name"
            });
        }

        const categoryId = await createCategory(
            category_name.trim(),
            slug,
            description
        );

        return res.status(201).json({
            success: true,
            message: "Category created successfully",
            category_id: categoryId
        });

    } catch (error) {
        console.error("Add Category Error:", error.message);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "Category already exists"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Unable to create category"
        });
    }
};

// ======================================
// GET ALL CATEGORIES
// ======================================
export const getCategories = async (req, res) => {
    try {
        const { search = "", status = "" } = req.query;

        if (status && !["active", "inactive"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid category status"
            });
        }

        const categories = await getAllCategories(search, status);

        return res.status(200).json({
            success: true,
            count: categories.length,
            categories
        });

    } catch (error) {
        console.error("Get Categories Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch categories"
        });
    }
};

// ======================================
// GET CATEGORY BY ID
// ======================================
export const getCategoryDetails = async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({
                success: false,
                message: "Invalid category ID"
            });
        }

        const category = await getCategoryById(id);

        if (!category) {
            return res.status(404).json({
                success: false,
                message: "Category not found"
            });
        }

        return res.status(200).json({
            success: true,
            category
        });

    } catch (error) {
        console.error("Get Category Details Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch category"
        });
    }
};

// ======================================
// UPDATE CATEGORY
// ======================================
export const editCategory = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { category_name, description = "" } = req.body;

        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({
                success: false,
                message: "Invalid category ID"
            });
        }

        if (!category_name || !category_name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Category name is required"
            });
        }

        const slug = generateSlug(category_name.trim());

        if (!slug) {
            return res.status(400).json({
                success: false,
                message: "Invalid category name"
            });
        }

        const category = await getCategoryById(id);

        if (!category) {
            return res.status(404).json({
                success: false,
                message: "Category not found"
            });
        }

        await updateCategory(
            id,
            category_name.trim(),
            slug,
            description
        );

        return res.status(200).json({
            success: true,
            message: "Category updated successfully"
        });

    } catch (error) {
        console.error("Edit Category Error:", error.message);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "Category name already exists"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Unable to update category"
        });
    }
};

// ======================================
// CHANGE CATEGORY STATUS
// ======================================
export const changeCategoryStatus = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { status } = req.body;

        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({
                success: false,
                message: "Invalid category ID"
            });
        }

        if (!["active", "inactive"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid category status"
            });
        }

        const category = await getCategoryById(id);

        if (!category) {
            return res.status(404).json({
                success: false,
                message: "Category not found"
            });
        }

        await updateCategoryStatus(id, status);

        return res.status(200).json({
            success: true,
            message: `Category ${status} successfully`
        });

    } catch (error) {
        console.error("Change Category Status Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to update category status"
        });
    }
};

// ======================================
// DELETE CATEGORY
// ======================================
export const removeCategory = async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({
                success: false,
                message: "Invalid category ID"
            });
        }

        const category = await getCategoryById(id);

        if (!category) {
            return res.status(404).json({
                success: false,
                message: "Category not found"
            });
        }

        const hasProducts = await hasProductsForCategory(id);

        if (hasProducts) {
            return res.status(409).json({
                success: false,
                message: "Cannot delete this category because it has products associated with it. Move or remove the products first."
            });
        }

        await deleteCategory(id);

        return res.status(200).json({
            success: true,
            message: "Category deleted successfully"
        });

    } catch (error) {
        console.error("Delete Category Error:", error.message);

        if (error.code === "ER_ROW_IS_REFERENCED_2") {
            return res.status(409).json({
                success: false,
                message: "Cannot delete category because products are associated with it"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Unable to delete category"
        });
    }
};
