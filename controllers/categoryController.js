const { db } = require('../db');
const { logActivity } = require('../utils/activityLog');

// Lists all categories for the ticket forms and filters
const getCategories = async (req, res) => {
    try {
        const query = 'SELECT ID, NAME FROM CATEGORIES ORDER BY NAME';
        const [rows] = await db.query(query);

        return res.status(200).json({
            status: 'success',
            results: rows.length,
            data: rows
        });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

// Admin adds a category. The UNIQUE constraint on NAME rejects duplicates
const createCategory = async (req, res) => {
    try {
        // req.body is undefined when no JSON is sent, so fall back to an empty object
        const body = req.body || {};
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (name.length < 2 || name.length > 100) {
            return res.status(400).json({ message: 'Category name must be 2 to 100 characters' });
        }

        const query = 'INSERT INTO CATEGORIES (NAME) VALUES (?)';
        const [result] = await db.query(query, [name]);

        await logActivity(req.user.id, 'CATEGORY_ADDED', `Category "${name}" added`, req.ip);

        return res.status(201).json({
            message: 'Category added',
            data: { id: result.insertId, name }
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'This category already exists' });
        }
        return res.status(500).json({ message: 'Database error' });
    }
};

// Admin renames a category
const renameCategory = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({ message: 'Invalid category id' });
        }

        // req.body is undefined when no JSON is sent, so fall back to an empty object
        const body = req.body || {};
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (name.length < 2 || name.length > 100) {
            return res.status(400).json({ message: 'Category name must be 2 to 100 characters' });
        }

        const query = 'UPDATE CATEGORIES SET NAME = ? WHERE ID = ?';
        const [result] = await db.query(query, [name, id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Category not found' });
        }

        await logActivity(req.user.id, 'CATEGORY_RENAMED', `Category #${id} renamed to "${name}"`, req.ip);

        return res.status(200).json({
            message: 'Category renamed',
            data: { id, name }
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'This category already exists' });
        }
        return res.status(500).json({ message: 'Database error' });
    }
};

// Admin deletes a category
const deleteCategory = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({ message: 'Invalid category id' });
        }

        // Read the name first so the activity log can show it
        const [rows] = await db.query('SELECT NAME FROM CATEGORIES WHERE ID = ?', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Category not found' });
        }

        // Tickets keep working because CATEGORY_ID is set to NULL by the foreign key (ON DELETE SET NULL)
        await db.query('DELETE FROM CATEGORIES WHERE ID = ?', [id]);

        await logActivity(req.user.id, 'CATEGORY_DELETED', `Category "${rows[0].NAME}" deleted`, req.ip);

        return res.status(200).json({ message: 'Category deleted' });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

module.exports = {
    getCategories,
    createCategory,
    renameCategory,
    deleteCategory
};
