# SupportDesk

Author: Ali EL-Maghrabi, KH5041CMD The Internet and Web Technologies

SupportDesk is a small help desk website. Customers open support tickets when they have a problem, support agents answer the tickets that are given to them, and an admin looks after the whole system. This repository is the backend: an Express API that stores everything in MySQL. The pages that use it are in the frontend repository: https://github.com/ae2500023/supportdesk-frontend

## Who uses it

- Customers (role `user`) sign up, open tickets, reply in their tickets and close a ticket once it is resolved.
- Support agents (role `agent`) see the tickets assigned to them, reply, and change the status and priority.
- The admin (role `admin`) sees every ticket, assigns tickets to agents, manages categories and users, and reads the activity log.

## Features

Everyone: sign up, log in with an optional remember me, edit the profile, change the password, choose a light or dark theme.

Customers: create a ticket with a title, description, category and priority, search and filter their own tickets, and reply inside a ticket. They get a notification when support replies or when the status or priority of their ticket changes.

Agents: search and filter the assigned tickets, reply, set the status and set the priority. They get a notification when a ticket is assigned to them, when the customer replies, or when the customer changes the status of their ticket (for example closes it).

Admin: dashboard with ticket counts, assign or unassign tickets, add, rename and delete categories, change user roles, deactivate or reactivate accounts, and view the activity log.

## Tech stack

Node.js, Express 5, MySQL (through the `mysql2` package) and plain HTML, CSS and JavaScript on the frontend. There is no WebSocket: the pages ask the API for new data every few seconds.

## Packages

These are the packages in `package.json`:

- `express`: the web framework, routes and middleware.
- `mysql2`: connects to MySQL with a connection pool and promises.
- `bcrypt`: hashes passwords before they are stored and checks them at login.
- `cookie-parser`: reads the `sid` cookie from the request.
- `cors`: lets the frontend on port 5500 call the API and send cookies.
- `dotenv`: loads the settings in `.env`.
- `express-rate-limit`: limits register and login to 10 tries per 15 minutes per IP.

## How login works

When a user logs in, the server makes a random session ID with `crypto.randomBytes(32)` and saves it in the `SESSIONS` table in MySQL. The browser only gets a cookie called `sid` that holds this ID. The cookie is `httpOnly` so JavaScript cannot read it, `sameSite` is `lax`, and `secure` follows `COOKIE_SECURE` in `.env`. If remember me is ticked, the cookie and the session row last 30 days. If not, the cookie has no `maxAge` and goes away when the browser closes, and the row expires after 1 day. Logout deletes the row, and deactivating a user deletes all of their rows.

## Setup

1. Install Node.js and MySQL, and start the MySQL server.
2. Create the database and a user for it:

   ```sql
   CREATE DATABASE supportdesk;
   CREATE USER 'supportdesk_user'@'localhost' IDENTIFIED BY 'choose_a_password';
   GRANT ALL PRIVILEGES ON supportdesk.* TO 'supportdesk_user'@'localhost';
   ```

3. Copy `.env.example` to `.env` and fill in `DB_USER`, `DB_PASSWORD` and the admin settings.
4. Run `npm install`.
5. Run `npm start`. The tables are created on the first start, together with the default categories and the default admin.

The server listens on `http://127.0.0.1:5000`. The default admin uses `ADMIN_USERNAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`, and it is only created when no admin exists yet. The admin password must be strong (8 or more characters with upper case, lower case, a number and a special character). Open the frontend from `http://127.0.0.1:5500`, because the CORS setting only allows that address.

## More documents

- API specification: [docs/api-spec.md](docs/api-spec.md)
- Database design: [docs/database.md](docs/database.md)
- Postman collection: [docs/SupportDesk.postman_collection.json](docs/SupportDesk.postman_collection.json). Import it into Postman, log in first and the other requests use the saved cookie.
- Frontend repository: https://github.com/ae2500023/supportdesk-frontend
