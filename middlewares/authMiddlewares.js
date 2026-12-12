const { db } = require('../db');
const { clearSessionCookie } = require('../utils/session');

// Checks the sid cookie against the SESSIONS table and loads the user.
// Always put it first in the route line, before verifyAdmin or verifyStaff.
const verifySession = async (req, res, next) => {
    const sid = req.cookies.sid;
    // Our session IDs are always 64 hex characters from crypto.randomBytes(32).
    // cookie-parser turns cookies that start with j: into JSON, so anything
    // that is not a 64 character string cannot be one of ours.
    if (typeof sid !== 'string' || sid.length !== 64) {
        return res.status(401).json({ message: 'Please log in first' });
    }

    try {
        // The JOIN gets the user in one query. An expired session or a
        // deactivated account finds no row, so it is treated as logged out.
        const query = `
            SELECT USERS.ID, USERS.USERNAME, USERS.EMAIL, USERS.ROLE, USERS.THEME
            FROM SESSIONS
            JOIN USERS ON USERS.ID = SESSIONS.USER_ID
            WHERE SESSIONS.ID = ?
            AND SESSIONS.EXPIRES_AT > NOW()
            AND USERS.IS_ACTIVE = TRUE
        `;
        const [rows] = await db.query(query, [sid]);

        if (rows.length === 0) {
            clearSessionCookie(res);
            return res.status(401).json({
                message: 'Your session has expired, please log in again'
            });
        }

        const user = rows[0];
        req.user = {
            id: user.ID,
            username: user.USERNAME,
            email: user.EMAIL,
            role: user.ROLE,
            theme: user.THEME
        };
        req.sessionId = sid;
        next();
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

// Needs verifySession to run first (it sets req.user), like the course's
// verifyToken then verifyAdmin: authRouter.get('/x', verifySession, verifyAdmin, handler);
const verifyAdmin = (req, res, next) => {
    if (req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Admins only' });
    }
    next();
};

// Agents and admins can pass. Also runs after verifySession.
const verifyStaff = (req, res, next) => {
    if (req.user.role !== 'agent' && req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Support staff only' });
    }
    next();
};

module.exports = {
    verifySession,
    verifyAdmin,
    verifyStaff
};
