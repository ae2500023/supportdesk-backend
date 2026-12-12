const bcrypt = require('bcrypt');
const { db } = require('../db');
const {
    sanitizeInput,
    validateEmail,
    validatePassword,
    validateUsername
} = require('../utils/validators');
const {
    createSession,
    setSessionCookie,
    setThemeCookie,
    clearSessionCookie,
    deleteSession,
    deleteExpiredSessions
} = require('../utils/session');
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

const loginUser = async (req, res) => {
    const { email, password, rememberMe } = req.body || {};

    // 1. Both fields are needed, and they must be strings
    const cleanEmail = sanitizeInput(email);
    if (!cleanEmail || typeof password !== 'string' || !password) {
        return res.status(400).json({ message: 'Email and password are required' });
    }

    // Only a real true counts, so "false" or "yes" from a bad client never remembers the user
    const remember = rememberMe === true;

    try {
        // 2. ? placeholders keep the email out of the SQL string
        const query = `
            SELECT ID, USERNAME, EMAIL, PASSWORD, ROLE, IS_ACTIVE, THEME
            FROM USERS
            WHERE EMAIL = ?
        `;
        const [rows] = await db.query(query, [cleanEmail]);
        const user = rows[0];

        // 3. Same message for an unknown email and a wrong password,
        // so the login form does not tell a guesser which part was wrong
        if (!user) {
            await logActivity(null, 'LOGIN_FAILED', 'Wrong email or password for ' + cleanEmail, req.ip);
            return res.status(401).json({ message: 'Invalid email or password.' });
        }

        // bcrypt.compare hashes the typed password and compares it with the stored hash
        const passwordMatches = await bcrypt.compare(password, user.PASSWORD);
        if (!passwordMatches) {
            await logActivity(user.ID, 'LOGIN_FAILED', 'Wrong email or password for ' + cleanEmail, req.ip);
            return res.status(401).json({ message: 'Invalid email or password.' });
        }

        // 4. Deactivated accounts cannot log in even with the right password
        if (!user.IS_ACTIVE) {
            await logActivity(user.ID, 'LOGIN_BLOCKED', 'Deactivated account tried to log in', req.ip);
            return res.status(403).json({
                message: 'This account has been deactivated. Please contact support.'
            });
        }

        // 5. Create the session row and send the cookie that holds only its ID
        await deleteExpiredSessions();
        const sessionId = await createSession(user.ID, remember);
        setSessionCookie(res, sessionId, remember);
        // Bring the saved theme back on this browser too
        setThemeCookie(res, user.THEME);

        let details = 'Logged in';
        if (remember) {
            details = 'Logged in (remember me)';
        }
        await logActivity(user.ID, 'LOGIN_SUCCESS', details, req.ip);

        return res.status(200).json({
            message: 'Logged in successfully',
            user: {
                id: user.ID,
                username: user.USERNAME,
                email: user.EMAIL,
                role: user.ROLE,
                theme: user.THEME
            }
        });
    } catch (error) {
        return res.status(500).json({ message: 'Login error' });
    }
};

// verifySession already found the user, so we only send it back
const getMe = async (req, res) => {
    return res.status(200).json({ user: req.user });
};

const logoutUser = async (req, res) => {
    try {
        // Deleting the row means the old cookie is useless even if someone copied it
        await deleteSession(req.sessionId);
        clearSessionCookie(res);

        await logActivity(req.user.id, 'LOGOUT', 'Logged out', req.ip);

        return res.status(200).json({ message: 'Logged out' });
    } catch (error) {
        return res.status(500).json({ message: 'Logout error' });
    }
};

module.exports = {
    registerUser,
    loginUser,
    getMe,
    logoutUser
};
