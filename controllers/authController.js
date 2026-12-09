const bcrypt = require('bcrypt');
const { db } = require('../db');
const {
    sanitizeInput,
    validateEmail,
    validatePassword,
    validateUsername
} = require('../utils/validators');
const { createSession, setSessionCookie } = require('../utils/session');
const { logActivity } = require('../utils/activityLog');

const registerUser = async (req, res) => {
    // req.body is undefined when no JSON is sent, so fall back to an empty object
    const { username, email, password } = req.body || {};

    // 1. Validate username (trimmed, but keep its case)
    const usernameError = validateUsername(username);
    if (usernameError) {
        return res.status(400).json({ message: usernameError });
    }
    const cleanUsername = username.trim();

    // 2. Clean and validate email
    const cleanEmail = sanitizeInput(email);
    const emailError = validateEmail(cleanEmail);
    if (emailError) {
        return res.status(400).json({ message: emailError });
    }

    // 3. Validate password (never trim or lowercase passwords)
    const passwordError = validatePassword(password);
    if (passwordError) {
        return res.status(400).json({ message: passwordError });
    }

    try {
        // 4. bcrypt hashes the password so the database never stores the real one
        const hashedPassword = await bcrypt.hash(password, 12);

        // 5. ? placeholders keep user input out of the SQL string (stops SQL injection)
        const query = `
            INSERT INTO USERS (USERNAME, EMAIL, PASSWORD, ROLE)
            VALUES (?, ?, ?, ?)
        `;
        const [result] = await db.query(query, [
            cleanUsername,
            cleanEmail,
            hashedPassword,
            'user'
        ]);

        // 6. Log the new user in for this browser session only (no remember me)
        const sessionId = await createSession(result.insertId, false);
        setSessionCookie(res, sessionId, false);

        await logActivity(result.insertId, 'REGISTER', 'New account created', req.ip);

        return res.status(201).json({
            message: 'Account created',
            user: {
                id: result.insertId,
                username: cleanUsername,
                email: cleanEmail,
                role: 'user',
                theme: 'light'
            }
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                message: 'An account with this email already exists'
            });
        }

        return res.status(500).json({
            message: 'Registration error'
        });
    }
};

module.exports = {
    registerUser
};
