const { app } = require('./index.js');
const {
  db,
  createUserTable,
  createSessionTable,
  createActivityLogTable,
  createCategoryTable,
  createTicketTable,
  createReplyTable,
  createNotificationTable
} = require('./db.js');
const { createDefaultAdmin, createDefaultCategories } = require('./utils/seed.js');
const dotenv = require('dotenv');
dotenv.config();

async function startServer() {
  try {
    await db.query(createUserTable);
    console.log('Users table created or already exists.');

    // Sessions point at USERS, so this one is created second
    await db.query(createSessionTable);
    console.log('Sessions table created or already exists.');

    // Activity logs also point at USERS
    await db.query(createActivityLogTable);
    console.log('Activity log table created or already exists.');

    // TICKETS points at USERS and CATEGORIES, so categories come first
    await db.query(createCategoryTable);
    console.log('Categories table created or already exists.');

    await db.query(createTicketTable);
    console.log('Tickets table created or already exists.');

    // REPLIES points at TICKETS, so it is created after it
    await db.query(createReplyTable);
    console.log('Replies table created or already exists.');

    // NOTIFICATIONS points at USERS and TICKETS, so it comes after both
    await db.query(createNotificationTable);
    console.log('Notifications table created or already exists.');

    // Needs the USERS table, so it runs after the tables are created
    await createDefaultAdmin();
    await createDefaultCategories();

    app.listen(process.env.PORT, process.env.HOSTNAME, (error) => {
      // Express 5 passes an error here, for example when the port is already in use
      if (error) {
        console.error('Could not start the server:', error.message);
        process.exitCode = 1;
        db.end();
        return;
      }

      console.log(`Server is running at http://${process.env.HOSTNAME}:${process.env.PORT}`);
    });
  } catch (error) {
    console.error('Error initializing the database:', error);
    process.exitCode = 1;
    await db.end();
  }
}

startServer();
