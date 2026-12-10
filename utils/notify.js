const { db } = require('../db.js');

// Saves one row in NOTIFICATIONS for a user. A notification problem must not
// break the ticket action, so on error we only print it and never throw.
const createNotification = async (userId, ticketId, message) => {
    // A ticket without an assigned agent has no one to notify
    if (userId === null || userId === undefined) {
        return;
    }

    try {
        const query = 'INSERT INTO NOTIFICATIONS (USER_ID, TICKET_ID, MESSAGE) VALUES (?, ?, ?)';
        await db.query(query, [userId, ticketId, message]);
    } catch (error) {
        console.error('Could not create notification:', error);
    }
};

module.exports = {
    createNotification
};
