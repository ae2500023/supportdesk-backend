const bcrypt = require('bcrypt');
const { db } = require('../db');
const { logActivity } = require('../utils/activityLog');
const { setThemeCookie } = require('../utils/session');
const {
    sanitizeInput,
    validateEmail,
    validatePassword,
    validateUsername
} = require('../utils/validators');

// Shows the logged in user's own profile (never the PASSWORD column)
const getProfile = async (req, res) => {
    try {
        // The id comes from the session (req.user), not from the URL,
        // so a user can only ever read their own row
        const query = `
            SELECT ID, USERNAME, EMAIL, ROLE, THEME, CREATED_AT
            FROM USERS
            WHERE ID = ?
        `;
        const [rows] = await db.query(query, [req.user.id]);

        if (rows.length === 0) {
            return res.status(404).json({ message: 'User not found' });
        }

        return res.status(200).json({ data: rows[0] });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

// Changes the username and email of the logged in user
const updateProfile = async (req, res) => {
    // req.body is undefined when no JSON is sent, so fall back to an empty object
    const { username, email } = req.body || {};

    const usernameError = validateUsername(username);
    if (usernameError) {
        return res.status(400).json({ message: usernameError });
    }
    const cleanUsername = username.trim();

    const cleanEmail = sanitizeInput(email);
    const emailError = validateEmail(cleanEmail);
    if (emailError) {
        return res.status(400).json({ message: emailError });
    }

    try {
        // WHERE ID = ? uses the session user, so nobody can edit another account
        const query = `
            UPDATE USERS
            SET USERNAME = ?, EMAIL = ?
            WHERE ID = ?
        `;
        await db.query(query, [cleanUsername, cleanEmail, req.user.id]);

        return res.status(200).json({
            message: 'Profile updated',
            data: { id: req.user.id, username: cleanUsername, email: cleanEmail }
        });
    } catch (error) {
        // EMAIL is UNIQUE in the table, so a taken email fails here
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                message: 'This email is already used by another account'
            });
        }
        return res.status(500).json({ message: 'Database error' });
    }
};

// Changes the password of the logged in user
const changePassword = async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};

    if (typeof currentPassword !== 'string' || !currentPassword ||
        typeof newPassword !== 'string' || !newPassword) {
        return res.status(400).json({
            message: 'Current password and new password are required'
        });
    }

    try {
        const [rows] = await db.query('SELECT PASSWORD FROM USERS WHERE ID = ?', [req.user.id]);
        if (rows.length === 0) {
            return res.status(404).json({ message: 'User not found' });
        }

        // The current password must be typed again, so a stolen open session cannot change it
        const passwordMatches = await bcrypt.compare(currentPassword, rows[0].PASSWORD);
        if (!passwordMatches) {
            return res.status(400).json({ message: 'Current password is incorrect' });
        }

        const passwordError = validatePassword(newPassword);
        if (passwordError) {
            return res.status(400).json({ message: passwordError });
        }
        if (newPassword === currentPassword) {
            return res.status(400).json({ message: 'New password must be different' });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 12);
        await db.query('UPDATE USERS SET PASSWORD = ? WHERE ID = ?', [hashedPassword, req.user.id]);

        // Delete the other sessions so any other device is logged out,
        // but keep this one so the user stays logged in here
        await db.query('DELETE FROM SESSIONS WHERE USER_ID = ? AND ID <> ?', [
            req.user.id,
            req.sessionId
        ]);

        await logActivity(req.user.id, 'PASSWORD_CHANGED', 'Password changed', req.ip);

        return res.status(200).json({ message: 'Password changed' });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

// Saves the light or dark theme of the logged in user
const updateTheme = async (req, res) => {
    const { theme } = req.body || {};

    // Only the two allowed values are accepted
    const allowedThemes = ['light', 'dark'];
    if (!allowedThemes.includes(theme)) {
        return res.status(400).json({ message: "Theme must be 'light' or 'dark'" });
    }

    try {
        await db.query('UPDATE USERS SET THEME = ? WHERE ID = ?', [theme, req.user.id]);

        // Also keep it in the theme cookie so the page can use it straight away
        setThemeCookie(res, theme);

        return res.status(200).json({ message: 'Theme saved', data: { theme } });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

module.exports = {
    getProfile,
    updateProfile,
    changePassword,
    updateTheme
};
