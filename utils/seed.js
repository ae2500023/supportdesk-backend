const bcrypt = require('bcrypt');
const { db } = require('../db.js');
const { sanitizeInput, validatePassword } = require('./validators');

// Runs on every start but only creates an admin when there is none yet,
// so the first person can log in and promote other users.
const createDefaultAdmin = async () => {
    try {
        const { ADMIN_USERNAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

        if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
            console.log('No default admin created: set ADMIN_EMAIL and ADMIN_PASSWORD in .env');
            return;
        }

        const [rows] = await db.query("SELECT COUNT(*) AS TOTAL FROM USERS WHERE ROLE = 'admin'");
        if (rows[0].TOTAL > 0) {
            return;
        }

        // The admin password must follow the same rules as every other password
        const passwordError = validatePassword(ADMIN_PASSWORD);
        if (passwordError) {
            console.log(`No default admin created: ${passwordError}`);
            return;
        }

        // Store only the bcrypt hash, never the password from .env
        const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 12);
        const username = ADMIN_USERNAME || 'admin';
        const email = sanitizeInput(ADMIN_EMAIL);

        const query = `INSERT INTO USERS (USERNAME, EMAIL, PASSWORD, ROLE)
            VALUES (?, ?, ?, 'admin')`;
        await db.query(query, [username, email, hashedPassword]);
        console.log('Default admin account created');
    } catch (error) {
        console.error('Could not create the default admin:', error);
    }
};

// Fills CATEGORIES on the first start only, so categories the admin
// deleted or renamed later do not come back after a restart.
const createDefaultCategories = async () => {
    try {
        const [rows] = await db.query('SELECT COUNT(*) AS TOTAL FROM CATEGORIES');
        if (rows[0].TOTAL > 0) {
            return;
        }

        const names = ['General', 'Account', 'Billing', 'Technical'];
        for (const name of names) {
            await db.query('INSERT INTO CATEGORIES (NAME) VALUES (?)', [name]);
        }
        console.log('Default categories created');
    } catch (error) {
        console.error('Could not create the default categories:', error);
    }
};

module.exports = {
    createDefaultAdmin,
    createDefaultCategories
};
