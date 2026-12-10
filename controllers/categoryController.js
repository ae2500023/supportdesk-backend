const { db } = require('../db');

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

module.exports = {
    getCategories
};
