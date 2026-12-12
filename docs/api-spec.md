# SupportDesk API specification

Base URL: `http://127.0.0.1:5000`

All requests and responses use JSON. The frontend runs on `http://127.0.0.1:5500`, so every `fetch` call must use `credentials: 'include'` for the cookie to be sent.

## How login works

When a user logs in, the server creates a random session ID and stores it in the MySQL table `SESSIONS`. The browser only gets a cookie called `sid` that holds this ID, nothing else about the user. If "remember me" is ticked, the cookie lasts 30 days and the session row expires after 30 days. If it is not ticked, the cookie has no `maxAge` (it is deleted when the browser closes) and the row expires after 1 day. The cookie is `httpOnly` (JavaScript cannot read it), `sameSite: 'lax'` (other sites cannot send it with their own forms or fetch calls, only when the user follows a normal link to us) and `secure` is taken from `COOKIE_SECURE` in `.env` (true only when served over HTTPS). Logout deletes the session row.

The non-sensitive `theme` cookie also exists, so the page can read the theme before the API answers.

Rows that come straight from a database query (profile, tickets, replies, categories, notifications, users, logs) use the upper case column names as JSON keys, for example `ID`, `TITLE` and `CREATED_AT`. Anything the code builds itself uses lower case keys: the `user` object of register, login and `/auth/me`, the objects in `data` of create and update answers, and wrapper or count fields such as `unread`, `counts`, `total`, `unassigned`, `ticket` and `replies`.

## JSON shapes

| Type | Shape |
| --- | --- |
| Error | `{ "message": "..." }` |
| List | `{ "status": "success", "results": 2, "data": [ ... ] }` |
| One item | `{ "data": { ... } }` |
| Create, update, delete | `{ "message": "...", "data": ... }` (`data` is optional) |
| Register and login | `{ "message": "...", "user": { "id", "username", "email", "role", "theme" } }` (these keys are lower case) |
| `GET /auth/me` | `{ "user": { "id", "username", "email", "role", "theme" } }` |

## Status codes

| Code | Meaning |
| --- | --- |
| 200 | OK |
| 201 | Created |
| 400 | Bad input (missing field, wrong type, value not allowed), or a body that is not valid JSON (`{ "message": "Request body is not valid JSON" }`) |
| 401 | Not logged in, or the session expired |
| 403 | Logged in but not allowed, or the account is deactivated |
| 404 | The item does not exist, or the address is not an API route (`{ "message": "Route not found" }`) |
| 409 | Duplicate (email or category name already used) |
| 413 | The request body is too large, `{ "message": "Request body is too large" }` |
| 429 | Too many tries (rate limit on register and login), `{ "message": "Too many attempts, please try again in 15 minutes." }` |
| 500 | Server or database error, for example `{ "message": "Database error" }` (register and login use `Registration error` and `Login error`), never the raw error. Errors nothing else caught answer `{ "message": "Server error" }` |

## Who can call what

Roles are `user` (customer), `agent` and `admin`. "Logged in" means any role. "Staff" means agent or admin. The server checks the `sid` cookie with `verifySession`, then `verifyStaff` or `verifyAdmin` where needed.

Rate limiting: only `POST /auth/register` and `POST /auth/login` are limited, to 10 tries per 15 minutes per IP. After that the server answers 429.

## Auth

### POST /auth/register

Who: anyone. Rate limited. Logs the new user in for this browser session (sets the `sid` cookie without remember me).

Request:

```json
{
  "username": "ali",
  "email": "ali@example.com",
  "password": "Str0ng!Pass"
}
```

Success (201):

```json
{
  "message": "Account created",
  "user": { "id": 1, "username": "ali", "email": "ali@example.com", "role": "user", "theme": "light" }
}
```

Errors:
- 400: the username is missing or not 2 to 50 characters, the email is missing, longer than 255 characters or not valid, or the password is not at least 8 characters with an upper case letter, a lower case letter, a number and a special character.
- 409: `An account with this email already exists`.
- 429: too many tries.
- 500: `Registration error`.

### POST /auth/login

Who: anyone. Rate limited. Sets the `sid` cookie and the `theme` cookie.

Request:

```json
{
  "email": "ali@example.com",
  "password": "Str0ng!Pass",
  "rememberMe": true
}
```

Only a real `true` for `rememberMe` counts as remember me.

Success (200):

```json
{
  "message": "Logged in successfully",
  "user": { "id": 1, "username": "ali", "email": "ali@example.com", "role": "user", "theme": "light" }
}
```

Errors:
- 400: `Email and password are required`.
- 401: `Invalid email or password.` (the same message for an unknown email and a wrong password).
- 403: `This account has been deactivated. Please contact support.`
- 429: too many tries.
- 500: `Login error`.

### POST /auth/logout

Who: logged in. Deletes the session row and clears the `sid` cookie.

Success (200):

```json
{ "message": "Logged out" }
```

Errors:
- 401: not logged in or the session expired.
- 500: `Logout error`.

### GET /auth/me

Who: logged in. Used by every page to find out who the user is.

Success (200):

```json
{
  "user": { "id": 1, "username": "ali", "email": "ali@example.com", "role": "user", "theme": "light" }
}
```

Errors:
- 401: `Please log in first` (no cookie) or `Your session has expired, please log in again` (unknown or expired session, or the account was deactivated).

## Profile

### GET /profile

Who: logged in.

Success (200):

```json
{
  "data": {
    "ID": 1,
    "USERNAME": "ali",
    "EMAIL": "ali@example.com",
    "ROLE": "user",
    "THEME": "light",
    "CREATED_AT": "2026-12-09T10:00:00.000Z"
  }
}
```

Errors:
- 401: not logged in.
- 404: `User not found`.

### PUT /profile

Who: logged in. Changes the username and email.

Request:

```json
{ "username": "ali2", "email": "ali2@example.com" }
```

Success (200):

```json
{ "message": "Profile updated", "data": { "id": 1, "username": "ali2", "email": "ali2@example.com" } }
```

Errors:
- 400: the username is not 2 to 50 characters, or the email is missing, longer than 255 characters or not valid.
- 401: not logged in.
- 409: `This email is already used by another account`.

### PUT /profile/password

Who: logged in. Needs the current password. Logs the user out of all other devices (their other session rows are deleted).

Request:

```json
{ "currentPassword": "Str0ng!Pass", "newPassword": "N3w!Password" }
```

Success (200):

```json
{ "message": "Password changed" }
```

Errors:
- 400: a field is missing, the current password is incorrect, the new password is too weak, or the new password is the same as the current one.
- 401: not logged in.
- 404: `User not found`.

### PUT /profile/theme

Who: logged in. Saves the theme in `USERS.THEME` and sets the `theme` cookie.

Request:

```json
{ "theme": "dark" }
```

Success (200):

```json
{ "message": "Theme saved", "data": { "theme": "dark" } }
```

Errors:
- 400: the theme is not `light` or `dark`.
- 401: not logged in.

## Tickets

Rules: a customer only sees and replies to their own tickets. An agent only sees tickets assigned to them. An admin sees all tickets. A ticket the user may not see answers 403 on the single ticket routes, and is left out of the list.

The status flow is Open, In Progress, Resolved, Closed. Priority is Low, Medium, High or Urgent (default Medium).

### POST /tickets

Who: user (customer). Agents and admins get 403. The owner of the ticket is the logged in user.

Request (`categoryId` and `priority` are optional):

```json
{
  "title": "Cannot reset my password",
  "description": "The reset link says it is expired.",
  "categoryId": 2,
  "priority": "High"
}
```

Success (201):

```json
{ "message": "Ticket created", "data": { "id": 7 } }
```

Errors:
- 400: the title is not 3 to 150 characters, the description is not 1 to 5000 characters, the priority is not allowed, or the category is unknown.
- 401: not logged in.
- 403: `Only customers can open tickets`.

### GET /tickets

Who: logged in. The result depends on the role (own tickets, assigned tickets or all tickets). Most recently changed first.

Query (all optional): `search` (keyword in the title), `status`, `priority`, `category` (category id).

Example: `GET /tickets?status=Open&priority=High&search=password`

Success (200):

```json
{
  "status": "success",
  "results": 1,
  "data": [
    {
      "ID": 7,
      "TITLE": "Cannot reset my password",
      "PRIORITY": "High",
      "STATUS": "Open",
      "CREATED_AT": "2026-12-09T10:00:00.000Z",
      "UPDATED_AT": "2026-12-09T10:00:00.000Z",
      "CATEGORY_ID": 2,
      "CATEGORY_NAME": "Account",
      "CUSTOMER_NAME": "ali",
      "AGENT_NAME": null
    }
  ]
}
```

Errors:
- 400: `status` or `priority` is not an allowed value, `category` is not a positive number, or `search` is not text.
- 401: not logged in.

### GET /tickets/:id

Who: logged in (only if the ticket is visible to them). Returns the ticket with its replies, oldest reply first. The ticket page calls this every 5 seconds.

Success (200):

```json
{
  "data": {
    "ticket": {
      "ID": 7,
      "TITLE": "Cannot reset my password",
      "DESCRIPTION": "The reset link says it is expired.",
      "PRIORITY": "High",
      "STATUS": "Open",
      "CREATED_AT": "2026-12-09T10:00:00.000Z",
      "UPDATED_AT": "2026-12-09T10:00:00.000Z",
      "CATEGORY_ID": 2,
      "USER_ID": 1,
      "ASSIGNED_TO": null,
      "CATEGORY_NAME": "Account",
      "CUSTOMER_NAME": "ali",
      "AGENT_NAME": null
    },
    "replies": [
      { "ID": 1, "MESSAGE": "Any news?", "CREATED_AT": "2026-12-09T11:00:00.000Z", "USERNAME": "ali", "ROLE": "user" }
    ]
  }
}
```

Errors:
- 400: `Invalid ticket ID`.
- 401: not logged in.
- 403: `You cannot view this ticket`.
- 404: `Ticket not found`.

### POST /tickets/:id/replies

Who: logged in (only on a ticket visible to them). Creates a notification for the other party (the assigned agent when a customer replies, the customer when staff replies).

Request:

```json
{ "message": "We are looking into it." }
```

Success (201):

```json
{ "message": "Reply added", "data": { "id": 2 } }
```

Errors:
- 400: the id is not valid, the message is not 1 to 2000 characters, or the ticket is closed (`This ticket is closed`).
- 401: not logged in.
- 403: `You cannot reply to this ticket`.
- 404: `Ticket not found`.

### PUT /tickets/:id/status

Who: logged in, on a ticket they can see. Agents and admins can set any status. A customer may only set their own ticket to Closed, and only when it is Resolved. Creates a notification for the other party. Staff changes are written to the activity log.

Request:

```json
{ "status": "In Progress" }
```

Success (200):

```json
{ "message": "Status updated", "data": { "id": 7, "status": "In Progress" } }
```

Errors:
- 400: the status is not Open, In Progress, Resolved or Closed, the id is not valid, or the ticket already has this status.
- 401: not logged in.
- 403: `You cannot change this ticket`, or for a customer `You can close a ticket once it is resolved`.
- 404: `Ticket not found`.

### PUT /tickets/:id/priority

Who: agent or admin, on a ticket they can see. Creates a notification for the customer.

Request:

```json
{ "priority": "Urgent" }
```

Success (200):

```json
{ "message": "Priority updated", "data": { "id": 7, "priority": "Urgent" } }
```

Errors:
- 400: the id is not valid, the priority is not Low, Medium, High or Urgent, or the ticket already has this priority.
- 401: not logged in.
- 403: `Support staff only` for a customer, or `You cannot change this ticket`.
- 404: `Ticket not found`.

### PUT /tickets/:id/assign

Who: admin. Creates a notification for the agent. Send `"agentId": null` to unassign the ticket.

Request:

```json
{ "agentId": 3 }
```

Success (200):

```json
{ "message": "Ticket assigned", "data": { "id": 7, "agentId": 3 } }
```

Errors:
- 400: the id is not valid, or `agentId` is not null and not an active user with the role agent (`Choose an active support agent`), the ticket already has that assignment (`Ticket is already assigned to this agent` or `Ticket is already unassigned`), or the agent is the customer who made the ticket (`An agent cannot be assigned their own ticket`).
- 401: not logged in.
- 403: `Admins only`.
- 404: `Ticket not found`.

## Categories

### GET /categories

Who: logged in. Sorted by name.

Success (200):

```json
{
  "status": "success",
  "results": 4,
  "data": [
    { "ID": 2, "NAME": "Account" },
    { "ID": 3, "NAME": "Billing" },
    { "ID": 1, "NAME": "General" },
    { "ID": 4, "NAME": "Technical" }
  ]
}
```

Errors:
- 401: not logged in.

### POST /categories

Who: admin.

Request:

```json
{ "name": "Shipping" }
```

Success (201):

```json
{ "message": "Category added", "data": { "id": 5, "name": "Shipping" } }
```

Errors:
- 400: the name is missing or not 2 to 100 characters.
- 401: not logged in.
- 403: `Admins only`.
- 409: `This category already exists`.

### PUT /categories/:id

Who: admin.

Request:

```json
{ "name": "Delivery" }
```

Success (200):

```json
{ "message": "Category renamed", "data": { "id": 5, "name": "Delivery" } }
```

Errors:
- 400: the id or name is not valid.
- 401: not logged in.
- 403: `Admins only`.
- 404: `Category not found`.
- 409: `This category already exists`.

### DELETE /categories/:id

Who: admin. Tickets in this category keep existing and their category becomes empty.

Success (200):

```json
{ "message": "Category deleted" }
```

Errors:
- 400: the id is not valid.
- 401: not logged in.
- 403: `Admins only`.
- 404: `Category not found`.

## Notifications

Pages call `GET /notifications?unread=true` every 10 seconds to update the unread count. There is no WebSocket.

### GET /notifications

Who: logged in. Returns only the newest 30 notifications of the current user, newest first. Add `?unread=true` to get only the unread ones. `unread` in the answer is the number of all unread notifications, even when the list is cut at 30.

Success (200):

```json
{
  "status": "success",
  "results": 1,
  "unread": 1,
  "data": [
    { "ID": 12, "TICKET_ID": 7, "MESSAGE": "Support replied to your ticket #7", "IS_READ": 0, "CREATED_AT": "2026-12-09T11:05:00.000Z" }
  ]
}
```

`IS_READ` is 0 or 1 because MySQL stores booleans as numbers.

Errors:
- 401: not logged in.

### PUT /notifications/:id/read

Who: logged in (own notifications only).

Success (200):

```json
{ "message": "Notification marked as read" }
```

Errors:
- 400: `Invalid notification id`.
- 401: not logged in.
- 404: `Notification not found` (it does not exist or belongs to another user).

### PUT /notifications/read-all

Who: logged in. Marks all of the user's notifications as read.

Success (200):

```json
{ "message": "All notifications marked as read" }
```

Errors:
- 401: not logged in.

## Admin

All admin routes need a logged in admin. A customer or agent gets 403 (`Admins only`), and a user who is not logged in gets 401.

### GET /dashboard/stats

Ticket counts by status, the total, and the number of tickets nobody is assigned to (closed tickets are not counted as unassigned).

Success (200):

```json
{
  "data": {
    "counts": { "Open": 8, "In Progress": 6, "Resolved": 4, "Closed": 2 },
    "total": 20,
    "unassigned": 5
  }
}
```

### GET /users

Query (optional): `search` (username or email), `role` (`user`, `agent` or `admin`). Newest accounts first. The password is never sent.

Success (200):

```json
{
  "status": "success",
  "results": 1,
  "data": [
    { "ID": 1, "USERNAME": "ali", "EMAIL": "ali@example.com", "ROLE": "user", "IS_ACTIVE": 1, "CREATED_AT": "2026-12-09T10:00:00.000Z" }
  ]
}
```

Errors:
- 400: `Role must be user, agent or admin`.

### PUT /users/:id/role

Changing the role of an agent to `user` or `admin` also unassigns their open tickets (closed tickets keep the agent).

Request:

```json
{ "role": "agent" }
```

Success (200):

```json
{ "message": "Role updated", "data": { "id": 3, "role": "agent" } }
```

Errors:
- 400: the id is not valid, the role is not `user`, `agent` or `admin`, or the admin tries to change their own role.
- 404: `User not found`.

### PUT /users/:id/status

Deactivates or reactivates an account. Deactivating also deletes all of that user's sessions, so they are logged out at once. It also unassigns their open tickets (closed tickets keep the agent), so the admin can give them to someone else.

Request:

```json
{ "isActive": false }
```

Success (200):

```json
{ "message": "User deactivated", "data": { "id": 3, "isActive": false } }
```

Reactivating answers `User reactivated`.

Errors:
- 400: the id is not valid, `isActive` is not true or false, or the admin tries to change their own status.
- 404: `User not found`.

### GET /logs

Activity logs: sign-ups, login success and failure with IP address and time, logouts and admin actions. Newest first, at most 200 rows.

Query (optional): `action`, one action name in upper case (for example `LOGIN_FAILED`). The actions are REGISTER, LOGIN_SUCCESS, LOGIN_FAILED, LOGIN_BLOCKED, LOGOUT, PASSWORD_CHANGED, TICKET_STATUS, TICKET_PRIORITY, TICKET_ASSIGNED, ROLE_CHANGED, USER_DEACTIVATED, USER_REACTIVATED, CATEGORY_ADDED, CATEGORY_RENAMED and CATEGORY_DELETED.

Success (200):

```json
{
  "status": "success",
  "results": 1,
  "data": [
    { "ID": 30, "ACTION": "LOGIN_SUCCESS", "DETAILS": "Logged in", "IP_ADDRESS": "127.0.0.1", "CREATED_AT": "2026-12-09T10:05:00.000Z", "USERNAME": "ali" }
  ]
}
```

`USERNAME` is null when the log row has no user (a failed login with an unknown email).

Errors:
- 400: `Action can only have letters and underscores`.
