const { db } = require('../db');
const {
    sanitizeInput,
    validateEmail,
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

module.exports = {
    getProfile,
    updateProfile
};
