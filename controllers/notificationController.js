const { db } = require('../db');

// Lists the newest 30 notifications of the logged in user
const getNotifications = async (req, res) => {
    try {
        // ?unread=true only returns the ones not read yet
        let query = 'SELECT ID, TICKET_ID, MESSAGE, IS_READ, CREATED_AT FROM NOTIFICATIONS WHERE USER_ID = ?';
        if (req.query.unread === 'true') {
            query += ' AND IS_READ = FALSE';
        }
        query += ' ORDER BY CREATED_AT DESC, ID DESC LIMIT 30';
        const [rows] = await db.query(query, [req.user.id]);

        // The unread count is separate so the bell badge is right even with a LIMIT
        const countQuery = 'SELECT COUNT(*) AS UNREAD FROM NOTIFICATIONS WHERE USER_ID = ? AND IS_READ = FALSE';
        const [countRows] = await db.query(countQuery, [req.user.id]);

        return res.status(200).json({
            status: 'success',
            results: rows.length,
            unread: countRows[0].UNREAD,
            data: rows
        });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

// Marks one notification as read
const markAsRead = async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ message: 'Invalid notification id' });
    }

    try {
        // The USER_ID check stops users touching other people's notifications
        const query = 'UPDATE NOTIFICATIONS SET IS_READ = TRUE WHERE ID = ? AND USER_ID = ?';
        const [result] = await db.query(query, [id, req.user.id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Notification not found' });
        }

        return res.status(200).json({ message: 'Notification marked as read' });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

// Marks every notification of the logged in user as read
const markAllAsRead = async (req, res) => {
    try {
        const query = 'UPDATE NOTIFICATIONS SET IS_READ = TRUE WHERE USER_ID = ?';
        await db.query(query, [req.user.id]);

        return res.status(200).json({ message: 'All notifications marked as read' });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

module.exports = {
    getNotifications,
    markAsRead,
    markAllAsRead
};
