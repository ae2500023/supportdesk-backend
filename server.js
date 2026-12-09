const { app } = require('./index.js');
const { db, createUserTable, createSessionTable, createActivityLogTable } = require('./db.js');
const { createDefaultAdmin } = require('./utils/seed.js');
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

    // Needs the USERS table, so it runs after the tables are created
    await createDefaultAdmin();

    app.listen(process.env.PORT, process.env.HOSTNAME, () => {
      console.log(`Server is running at http://${process.env.HOSTNAME}:${process.env.PORT}`);
    });
  } catch (error) {
    console.error('Error initializing the database:', error);
    process.exitCode = 1;
    await db.end();
  }
}

startServer();
