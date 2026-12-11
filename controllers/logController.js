const { db } = require('../db');

// Latest activity log rows for the admin, optionally only one action
const getLogs = async (req, res) => {
    const { action } = req.query;

    // Only letters and underscore, like LOGIN_FAILED, so odd values are rejected early
    if (action !== undefined && action !== '') {
        if (typeof action !== 'string' || !/^[A-Za-z_]+$/.test(action)) {
            return res.status(400).json({ message: 'Action can only have letters and underscores' });
        }
    }

    try {
        let query = `SELECT ACTIVITY_LOGS.ID, ACTIVITY_LOGS.ACTION, ACTIVITY_LOGS.DETAILS,
            ACTIVITY_LOGS.IP_ADDRESS, ACTIVITY_LOGS.CREATED_AT, USERS.USERNAME
            FROM ACTIVITY_LOGS
            LEFT JOIN USERS ON USERS.ID = ACTIVITY_LOGS.USER_ID
            WHERE 1 = 1`;
        const values = [];

        // The value goes in through a ? placeholder, never into the SQL text
        if (action) {
            query = query + ' AND ACTIVITY_LOGS.ACTION = ?';
            values.push(action);
        }

        query = query + ' ORDER BY ACTIVITY_LOGS.CREATED_AT DESC, ACTIVITY_LOGS.ID DESC LIMIT 200';

        const [rows] = await db.query(query, values);
        return res.status(200).json({ status: 'success', results: rows.length, data: rows });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

module.exports = {
    getLogs
};
