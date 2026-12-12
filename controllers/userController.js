const { db } = require('../db');
const { logActivity } = require('../utils/activityLog');

const ROLES = ['user', 'agent', 'admin'];

// Admin list of all users, with optional search and role filter (never the PASSWORD column)
const getUsers = async (req, res) => {
    const { search, role } = req.query;

    if (role !== undefined && role !== '' && !ROLES.includes(role)) {
        return res.status(400).json({ message: 'Role must be user, agent or admin' });
    }

    try {
        let query = 'SELECT ID, USERNAME, EMAIL, ROLE, IS_ACTIVE, CREATED_AT FROM USERS WHERE 1 = 1';
        const params = [];

        // The conditions are added to the string, but every value still goes through a ? placeholder
        if (typeof search === 'string' && search.trim() !== '') {
            query += ' AND (USERNAME LIKE ? OR EMAIL LIKE ?)';
            params.push(`%${search.trim()}%`, `%${search.trim()}%`);
        }
        if (role !== undefined && role !== '') {
            query += ' AND ROLE = ?';
            params.push(role);
        }
        // Newest users first, the ID breaks ties inside the same second
        query += ' ORDER BY CREATED_AT DESC, ID DESC';

        const [rows] = await db.query(query, params);

        return res.status(200).json({
            status: 'success',
            results: rows.length,
            data: rows
        });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

// Admin changes the role of another user
const changeUserRole = async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ message: 'Invalid user id' });
    }

    const { role } = req.body || {};
    if (typeof role !== 'string' || !ROLES.includes(role)) {
        return res.status(400).json({ message: 'Role must be user, agent or admin' });
    }

    // Stops the last admin from locking themselves out by removing their own admin role
    if (id === req.user.id) {
        return res.status(400).json({ message: 'You cannot change your own role' });
    }

    try {
        const [result] = await db.query('UPDATE USERS SET ROLE = ? WHERE ID = ?', [role, id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'User not found' });
        }

        if (role !== 'agent') {
            // Same idea as deactivating: a user who is no longer an agent cannot keep open tickets
            await db.query("UPDATE TICKETS SET ASSIGNED_TO = NULL WHERE ASSIGNED_TO = ? AND STATUS <> 'Closed'", [id]);
        }

        await logActivity(req.user.id, 'ROLE_CHANGED', `User #${id} is now ${role}`, req.ip);

        return res.status(200).json({
            message: 'Role updated',
            data: { id, role }
        });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

// Admin deactivates or reactivates an account
const changeUserStatus = async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ message: 'Invalid user id' });
    }

    const { isActive } = req.body || {};
    if (typeof isActive !== 'boolean') {
        return res.status(400).json({ message: 'isActive must be true or false' });
    }

    if (id === req.user.id) {
        return res.status(400).json({ message: 'You cannot change your own status' });
    }

    try {
        const [result] = await db.query('UPDATE USERS SET IS_ACTIVE = ? WHERE ID = ?', [isActive, id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'User not found' });
        }

        if (!isActive) {
            // Deleting every session row logs the user out on all devices at once.
            // This is a big reason the sessions live in the database and not in a cookie.
            await db.query('DELETE FROM SESSIONS WHERE USER_ID = ?', [id]);

            // Their open tickets go back to unassigned so the admin can give them to someone else
            await db.query("UPDATE TICKETS SET ASSIGNED_TO = NULL WHERE ASSIGNED_TO = ? AND STATUS <> 'Closed'", [id]);
        }

        const action = isActive ? 'USER_REACTIVATED' : 'USER_DEACTIVATED';
        await logActivity(req.user.id, action, `User #${id} ${isActive ? 'reactivated' : 'deactivated'}`, req.ip);

        return res.status(200).json({
            message: isActive ? 'User reactivated' : 'User deactivated',
            data: { id, isActive }
        });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

module.exports = {
    getUsers,
    changeUserRole,
    changeUserStatus
};
