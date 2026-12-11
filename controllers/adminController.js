const { db } = require('../db');

// Ticket counts for the admin dashboard
const getDashboardStats = async (req, res) => {
    try {
        const query = 'SELECT STATUS, COUNT(*) AS TOTAL FROM TICKETS GROUP BY STATUS';
        const [rows] = await db.query(query);

        // Start every status at 0 so a status with no tickets still shows up
        const counts = { 'Open': 0, 'In Progress': 0, 'Resolved': 0, 'Closed': 0 };
        let total = 0;
        for (const row of rows) {
            counts[row.STATUS] = row.TOTAL;
            total = total + row.TOTAL;
        }

        // Tickets nobody is working on yet (closed ones do not count)
        const unassignedQuery = "SELECT COUNT(*) AS TOTAL FROM TICKETS WHERE ASSIGNED_TO IS NULL AND STATUS <> 'Closed'";
        const [unassignedRows] = await db.query(unassignedQuery);
        const unassigned = unassignedRows[0].TOTAL;

        return res.status(200).json({ data: { counts, total, unassigned } });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

module.exports = {
    getDashboardStats
};
