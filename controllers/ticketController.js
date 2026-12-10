const { db } = require('../db');
const { PRIORITIES } = require('../utils/ticketRules');

// A customer opens a new support ticket
const createTicket = async (req, res) => {
    // Only customers (role 'user') open tickets, agents and admins answer them
    if (req.user.role !== 'user') {
        return res.status(403).json({ message: 'Only customers can open tickets' });
    }

    // req.body is undefined when no JSON is sent, so fall back to an empty object
    const { title, description, priority, categoryId } = req.body || {};

    if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 150) {
        return res.status(400).json({ message: 'Title must be between 3 and 150 characters' });
    }
    const cleanTitle = title.trim();

    if (typeof description !== 'string' || description.trim().length < 1 || description.trim().length > 5000) {
        return res.status(400).json({ message: 'Description must be between 1 and 5000 characters' });
    }
    const cleanDescription = description.trim();

    // Medium is the default when the form sends no priority
    let cleanPriority = 'Medium';
    if (priority !== undefined && priority !== null && priority !== '') {
        if (!PRIORITIES.includes(priority)) {
            return res.status(400).json({ message: 'Priority must be one of: ' + PRIORITIES.join(', ') });
        }
        cleanPriority = priority;
    }

    try {
        // The category is optional, but if it is sent it must really exist
        let cleanCategoryId = null;
        if (categoryId !== undefined && categoryId !== null && categoryId !== '') {
            const id = Number(categoryId);
            if (!Number.isSafeInteger(id) || id <= 0) {
                return res.status(400).json({ message: 'Unknown category' });
            }

            const [categories] = await db.query('SELECT ID FROM CATEGORIES WHERE ID = ?', [id]);
            if (categories.length === 0) {
                return res.status(400).json({ message: 'Unknown category' });
            }
            cleanCategoryId = id;
        }

        // The owner comes from the session, never from the request body
        const query = `
            INSERT INTO TICKETS (USER_ID, CATEGORY_ID, TITLE, DESCRIPTION, PRIORITY)
            VALUES (?, ?, ?, ?, ?)
        `;
        const [result] = await db.query(query, [
            req.user.id,
            cleanCategoryId,
            cleanTitle,
            cleanDescription,
            cleanPriority
        ]);

        return res.status(201).json({
            message: 'Ticket created',
            data: { id: result.insertId }
        });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

module.exports = {
    createTicket
};
