const { db } = require('../db.js');

// Saves one row in ACTIVITY_LOGS. A logging problem must not break login,
// so on error we only print it and never throw.
const logActivity = async (userId, action, details, ip) => {
    try {
        // DETAILS is VARCHAR(255), so cut longer text instead of losing the whole log row
        const shortDetails = typeof details === 'string' ? details.substring(0, 255) : details;
        const query = `INSERT INTO ACTIVITY_LOGS (USER_ID, ACTION, DETAILS, IP_ADDRESS)
            VALUES (?, ?, ?, ?)`;
        await db.query(query, [userId, action, shortDetails, ip]);
    } catch (error) {
        console.error('Could not write activity log:', error);
    }
};

module.exports = {
    logActivity
};
