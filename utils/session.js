const crypto = require('crypto');
const { db } = require('../db.js');

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

// The cookie carries only this random ID, the real data (who the user is)
// stays in the SESSIONS table on the server. 32 random bytes cannot be guessed.
const createSession = async (userId, rememberMe) => {
    const sessionId = crypto.randomBytes(32).toString('hex');
    let days = 1;
    if (rememberMe) {
        days = 30;
    }

    const query = `INSERT INTO SESSIONS (ID, USER_ID, REMEMBER_ME, EXPIRES_AT)
        VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))`;
    await db.query(query, [sessionId, userId, rememberMe, days]);

    return sessionId;
};

// httpOnly: JavaScript on the page cannot read the cookie, so an XSS bug cannot steal it.
// sameSite lax: the browser does not send it on cross-site POSTs, which blocks CSRF.
// secure: only sent over HTTPS when COOKIE_SECURE is true.
// No maxAge when remember me is off, so the browser deletes it when it closes.
const setSessionCookie = (res, sessionId, rememberMe) => {
    const options = {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.COOKIE_SECURE === 'true'
    };
    if (rememberMe) {
        options.maxAge = THIRTY_DAYS_MS;
    }
    res.cookie('sid', sessionId, options);
};

// The flags must match the ones used when the cookie was set, or the browser keeps it
const clearSessionCookie = (res) => {
    res.clearCookie('sid', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.COOKIE_SECURE === 'true'
    });
};

// This cookie is not secret, the page reads it with JavaScript to paint the right
// colours before the API answers, so httpOnly is off on purpose.
const setThemeCookie = (res, theme) => {
    res.cookie('theme', theme, {
        maxAge: 365 * 24 * 60 * 60 * 1000,
        sameSite: 'lax',
        secure: process.env.COOKIE_SECURE === 'true',
        httpOnly: false
    });
};

// Deleting the row is what really logs the user out, even if the cookie is kept
const deleteSession = async (sessionId) => {
    await db.query('DELETE FROM SESSIONS WHERE ID = ?', [sessionId]);
};

// Old rows are useless, this keeps the table small
const deleteExpiredSessions = async () => {
    await db.query('DELETE FROM SESSIONS WHERE EXPIRES_AT < NOW()');
};

module.exports = {
    createSession,
    setSessionCookie,
    clearSessionCookie,
    setThemeCookie,
    deleteSession,
    deleteExpiredSessions
};
