const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
dotenv.config();

// One pool shared by the whole app, settings come from .env
const db = mysql.createPool({
    host: process.env.DB_HOST,
    port: 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
});

// Create User Table
// PASSWORD holds the bcrypt hash, never the real password
const createUserTable = `CREATE TABLE IF NOT EXISTS USERS (
        ID INT AUTO_INCREMENT PRIMARY KEY,
        USERNAME VARCHAR(100) NOT NULL,
        EMAIL VARCHAR(255) UNIQUE NOT NULL,
        PASSWORD VARCHAR(255) NOT NULL,
        ROLE ENUM('user', 'agent', 'admin') NOT NULL DEFAULT 'user',
        IS_ACTIVE BOOLEAN NOT NULL DEFAULT TRUE,
        THEME ENUM('light', 'dark') NOT NULL DEFAULT 'light',
        CREATED_AT DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`;

// Create Session Table
// One row per logged in browser, deleted on logout or when the user is deactivated
const createSessionTable = `CREATE TABLE IF NOT EXISTS SESSIONS (
        ID VARCHAR(64) PRIMARY KEY,
        USER_ID INT NOT NULL,
        REMEMBER_ME BOOLEAN NOT NULL DEFAULT FALSE,
        EXPIRES_AT DATETIME NOT NULL,
        CREATED_AT DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (USER_ID) REFERENCES USERS(ID) ON DELETE CASCADE
    )
`;

// Create Activity Log Table
// USER_ID becomes NULL if the user is deleted, so the log history is kept
const createActivityLogTable = `CREATE TABLE IF NOT EXISTS ACTIVITY_LOGS (
        ID INT AUTO_INCREMENT PRIMARY KEY,
        USER_ID INT NULL,
        ACTION VARCHAR(50) NOT NULL,
        DETAILS VARCHAR(255),
        IP_ADDRESS VARCHAR(45),
        CREATED_AT DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (USER_ID) REFERENCES USERS(ID) ON DELETE SET NULL
    )
`;

// Create Category Table
// Tickets point at it, so it is created before TICKETS
const createCategoryTable = `CREATE TABLE IF NOT EXISTS CATEGORIES (
        ID INT AUTO_INCREMENT PRIMARY KEY,
        NAME VARCHAR(100) UNIQUE NOT NULL,
        CREATED_AT DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`;

// Create Ticket Table
// If a category or the assigned agent is deleted the ticket stays and the column becomes NULL
const createTicketTable = `CREATE TABLE IF NOT EXISTS TICKETS (
        ID INT AUTO_INCREMENT PRIMARY KEY,
        USER_ID INT NOT NULL,
        CATEGORY_ID INT NULL,
        ASSIGNED_TO INT NULL,
        TITLE VARCHAR(150) NOT NULL,
        DESCRIPTION TEXT NOT NULL,
        PRIORITY ENUM('Low', 'Medium', 'High', 'Urgent') NOT NULL DEFAULT 'Medium',
        STATUS ENUM('Open', 'In Progress', 'Resolved', 'Closed') NOT NULL DEFAULT 'Open',
        CREATED_AT DATETIME DEFAULT CURRENT_TIMESTAMP,
        UPDATED_AT DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (USER_ID) REFERENCES USERS(ID),
        FOREIGN KEY (CATEGORY_ID) REFERENCES CATEGORIES(ID) ON DELETE SET NULL,
        FOREIGN KEY (ASSIGNED_TO) REFERENCES USERS(ID) ON DELETE SET NULL
    )
`;

// Create Reply Table
// Replies are deleted together with their ticket
const createReplyTable = `CREATE TABLE IF NOT EXISTS REPLIES (
        ID INT AUTO_INCREMENT PRIMARY KEY,
        TICKET_ID INT NOT NULL,
        USER_ID INT NOT NULL,
        MESSAGE TEXT NOT NULL,
        CREATED_AT DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (TICKET_ID) REFERENCES TICKETS(ID) ON DELETE CASCADE,
        FOREIGN KEY (USER_ID) REFERENCES USERS(ID)
    )
`;

// Create Notification Table
// Notifications are deleted together with their user or ticket
const createNotificationTable = `CREATE TABLE IF NOT EXISTS NOTIFICATIONS (
        ID INT AUTO_INCREMENT PRIMARY KEY,
        USER_ID INT NOT NULL,
        TICKET_ID INT NULL,
        MESSAGE VARCHAR(255) NOT NULL,
        IS_READ BOOLEAN NOT NULL DEFAULT FALSE,
        CREATED_AT DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (USER_ID) REFERENCES USERS(ID) ON DELETE CASCADE,
        FOREIGN KEY (TICKET_ID) REFERENCES TICKETS(ID) ON DELETE CASCADE
    )`;

module.exports = {
    db,
    createUserTable,
    createSessionTable,
    createActivityLogTable,
    createCategoryTable,
    createTicketTable,
    createReplyTable,
    createNotificationTable
};
