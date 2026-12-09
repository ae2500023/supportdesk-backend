# SupportDesk API specification

Base URL: `http://127.0.0.1:5000`

All requests and responses use JSON. The frontend runs on `http://127.0.0.1:5500`, so every `fetch` call must use `credentials: 'include'` for the cookie to be sent.

## How login works

When a user logs in, the server creates a random session ID and stores it in the MySQL table `SESSIONS`. The browser only gets a cookie called `sid` that holds this ID, nothing else about the user. If "remember me" is ticked, the cookie lasts 30 days and the session row expires after 30 days. If it is not ticked, the cookie has no `maxAge` (it is deleted when the browser closes) and the row expires after 1 day. The cookie is `httpOnly` (JavaScript cannot read it), `sameSite: 'lax'` (other sites cannot send it with their own forms or fetch calls, only when the user follows a normal link to us) and `secure` is taken from `COOKIE_SECURE` in `.env` (true only when served over HTTPS). Logout deletes the session row.

The non-sensitive `theme` cookie also exists, so the page can read the theme before the API answers.

## JSON shapes

| Type | Shape |
| --- | --- |
| Error | `{ "message": "..." }` |
| List | `{ "status": "success", "results": 2, "data": [ ... ] }` |
| One item | `{ "data": { ... } }` |
| Create, update, delete | `{ "message": "...", "data": ... }` (`data` is optional) |
| Login and `/auth/me` | `{ "message": "...", "user": { "id", "username", "email", "role", "theme" } }` |

## Status codes

| Code | Meaning |
| --- | --- |
| 200 | OK |
| 201 | Created |
| 400 | Bad input (missing field, wrong type, value not allowed) |
| 401 | Not logged in, or the session expired |
| 403 | Logged in but not allowed, or the account is deactivated |
| 404 | The item does not exist (or the user is not allowed to see it) |
| 409 | Duplicate (email or category name already used) |
| 429 | Too many tries (rate limit on register and login) |
| 500 | Server or database error, always `{ "message": "Database error" }` |

## Who can call what

Roles are `user` (customer), `agent` and `admin`. "Logged in" means any role. "Staff" means agent or admin. The server checks the `sid` cookie with `verifySession`, then `verifyStaff` or `verifyAdmin` where needed.

Rate limiting: only `POST /auth/register` and `POST /auth/login` are limited, to 10 tries per 15 minutes per IP. After that the server answers 429.

## Auth

### POST /auth/register

Who: anyone. Rate limited.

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
{ "message": "Account created" }
```

Errors:
- 400: a field is missing, the email is not valid, or the password is not at least 8 characters with an upper case letter, a lower case letter, a number and a special character.
- 409: the email is already registered.
- 429: too many tries.

### POST /auth/login

Who: anyone. Rate limited. Sets the `sid` cookie.

Request:

```json
{
  "email": "ali@example.com",
  "password": "Str0ng!Pass",
  "rememberMe": true
}
```

Success (200):

```json
{
  "message": "Logged in",
  "user": { "id": 1, "username": "ali", "email": "ali@example.com", "role": "user", "theme": "light" }
}
```

Errors:
- 400: email or password is missing.
- 401: wrong email or password.
- 403: the account is deactivated.
- 429: too many tries.

### POST /auth/logout

Who: logged in. Deletes the session row and clears the `sid` cookie.

Success (200):

```json
{ "message": "Logged out" }
```

Errors:
- 401: not logged in.

### GET /auth/me

Who: logged in. Used by every page to find out who the user is.

Success (200):

```json
{
  "message": "Logged in",
  "user": { "id": 1, "username": "ali", "email": "ali@example.com", "role": "user", "theme": "light" }
}
```

Errors:
- 401: no cookie, unknown session or expired session.
- 403: the account is deactivated.

## Profile

### GET /profile

Who: logged in.

Success (200):

```json
{
  "data": {
    "id": 1,
    "username": "ali",
    "email": "ali@example.com",
    "role": "user",
    "theme": "light",
    "created_at": "2026-12-09T10:00:00.000Z"
  }
}
```

Errors:
- 401: not logged in.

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
- 400: a field is missing or the email is not valid.
- 401: not logged in.
- 409: the email belongs to another account.

### PUT /profile/password

Who: logged in. Needs the current password.

Request:

```json
{ "currentPassword": "Str0ng!Pass", "newPassword": "N3w!Password" }
```

Success (200):

```json
{ "message": "Password changed" }
```

Errors:
- 400: a field is missing, the new password is too weak, or the current password is wrong.
- 401: not logged in.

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

Rules: a customer only sees and replies to their own tickets. An agent only sees tickets assigned to them. An admin sees all tickets. A ticket that the user may not see answers 404.

The status flow is Open, In Progress, Resolved, Closed. Priority is Low, Medium, High or Urgent (default Medium).

### POST /tickets

Who: user (customer).

Request:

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
{
  "message": "Ticket created",
  "data": { "id": 7, "title": "Cannot reset my password", "status": "Open", "priority": "High" }
}
```

Errors:
- 400: title (max 150 characters) or description is missing, the priority is not allowed, or the category does not exist.
- 401: not logged in.
- 403: the role is not `user`.

### GET /tickets

Who: logged in. The result depends on the role (own tickets, assigned tickets or all tickets).

Query (all optional): `search` (keyword in the title), `status`, `priority`, `category` (category id).

Example: `GET /tickets?status=Open&priority=High&search=password`

Success (200):

```json
{
  "status": "success",
  "results": 1,
  "data": [
    {
      "id": 7,
      "title": "Cannot reset my password",
      "status": "Open",
      "priority": "High",
      "category": "Account",
      "created_at": "2026-12-09T10:00:00.000Z",
      "updated_at": "2026-12-09T10:00:00.000Z"
    }
  ]
}
```

Errors:
- 400: `status` or `priority` is not an allowed value.
- 401: not logged in.

### GET /tickets/:id

Who: logged in (only if the ticket is visible to them). Returns the ticket with its replies. The ticket page calls this every 5 seconds.

Success (200):

```json
{
  "data": {
    "id": 7,
    "title": "Cannot reset my password",
    "description": "The reset link says it is expired.",
    "status": "Open",
    "priority": "High",
    "category": "Account",
    "owner": "ali",
    "assigned_to": null,
    "replies": [
      { "id": 1, "user_id": 1, "username": "ali", "message": "Any news?", "created_at": "2026-12-09T11:00:00.000Z" }
    ]
  }
}
```

Errors:
- 400: the id is not a positive whole number.
- 401: not logged in.
- 404: the ticket does not exist or the user may not see it.

### POST /tickets/:id/replies

Who: logged in (only on a ticket visible to them). Creates a notification for the other party.

Request:

```json
{ "message": "We are looking into it." }
```

Success (201):

```json
{ "message": "Reply added", "data": { "id": 2, "ticket_id": 7 } }
```

Errors:
- 400: the id is not valid or the message is empty.
- 401: not logged in.
- 403: the ticket is Closed.
- 404: the ticket does not exist or the user may not see it.

### PUT /tickets/:id/status

Who: agent or admin on any ticket they can see. A customer may only set their own ticket to Closed, and only when it is Resolved. Creates a notification for the other party.

Request:

```json
{ "status": "In Progress" }
```

Success (200):

```json
{ "message": "Status updated", "data": { "id": 7, "status": "In Progress" } }
```

Errors:
- 400: the status is not Open, In Progress, Resolved or Closed.
- 401: not logged in.
- 403: the user is not allowed to make this change.
- 404: the ticket does not exist or the user may not see it.

### PUT /tickets/:id/priority

Who: agent or admin.

Request:

```json
{ "priority": "Urgent" }
```

Success (200):

```json
{ "message": "Priority updated", "data": { "id": 7, "priority": "Urgent" } }
```

Errors:
- 400: the priority is not Low, Medium, High or Urgent.
- 401: not logged in.
- 403: the user is a customer.
- 404: the ticket does not exist or the user may not see it.

### PUT /tickets/:id/assign

Who: admin. Creates a notification for the agent.

Request:

```json
{ "agentId": 3 }
```

Success (200):

```json
{ "message": "Ticket assigned", "data": { "id": 7, "assigned_to": 3 } }
```

Errors:
- 400: the id is not valid, or `agentId` is not an active user with the role agent.
- 401: not logged in.
- 403: the user is not an admin.
- 404: the ticket does not exist.

## Categories

### GET /categories

Who: logged in.

Success (200):

```json
{
  "status": "success",
  "results": 4,
  "data": [
    { "id": 1, "name": "General" },
    { "id": 2, "name": "Account" },
    { "id": 3, "name": "Billing" },
    { "id": 4, "name": "Technical" }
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
- 400: the name is missing or longer than 100 characters.
- 401: not logged in.
- 403: the user is not an admin.
- 409: the name already exists.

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
- 403: the user is not an admin.
- 404: the category does not exist.
- 409: the name already exists.

### DELETE /categories/:id

Who: admin. Tickets in this category keep existing and their category becomes empty.

Success (200):

```json
{ "message": "Category deleted" }
```

Errors:
- 400: the id is not valid.
- 401: not logged in.
- 403: the user is not an admin.
- 404: the category does not exist.

## Notifications

Pages call `GET /notifications?unread=true` every 10 seconds to update the unread count. There is no WebSocket.

### GET /notifications

Who: logged in. Returns only the notifications of the current user, newest first. Add `?unread=true` to get only the unread ones.

Success (200):

```json
{
  "status": "success",
  "results": 1,
  "data": [
    { "id": 12, "ticket_id": 7, "message": "New reply on ticket #7", "is_read": false, "created_at": "2026-12-09T11:05:00.000Z" }
  ]
}
```

Errors:
- 401: not logged in.

### PUT /notifications/:id/read

Who: logged in (own notifications only).

Success (200):

```json
{ "message": "Notification marked as read" }
```

Errors:
- 400: the id is not valid.
- 401: not logged in.
- 404: the notification does not exist or belongs to another user.

### PUT /notifications/read-all

Who: logged in. Marks all of the user's notifications as read.

Success (200):

```json
{ "message": "All notifications marked as read" }
```

Errors:
- 401: not logged in.

## Admin

All admin routes need a logged in admin. A customer or agent gets 403, and a user who is not logged in gets 401.

### GET /dashboard/stats

Ticket counts by status, plus the total.

Success (200):

```json
{
  "data": {
    "total": 20,
    "open": 8,
    "inProgress": 6,
    "resolved": 4,
    "closed": 2
  }
}
```

### GET /users

Query (optional): `search` (username or email), `role` (`user`, `agent` or `admin`).

Success (200):

```json
{
  "status": "success",
  "results": 1,
  "data": [
    { "id": 1, "username": "ali", "email": "ali@example.com", "role": "user", "is_active": true, "created_at": "2026-12-09T10:00:00.000Z" }
  ]
}
```

Errors:
- 400: `role` is not an allowed value.

### PUT /users/:id/role

Request:

```json
{ "role": "agent" }
```

Success (200):

```json
{ "message": "Role updated", "data": { "id": 3, "role": "agent" } }
```

Errors:
- 400: the id is not valid or the role is not `user`, `agent` or `admin`.
- 404: the user does not exist.

### PUT /users/:id/status

Deactivates or reactivates an account. Deactivating also deletes all of that user's sessions, so they are logged out at once.

Request:

```json
{ "isActive": false }
```

Success (200):

```json
{ "message": "User deactivated", "data": { "id": 3, "is_active": false } }
```

Errors:
- 400: the id is not valid, `isActive` is not true or false, or the admin tries to deactivate their own account.
- 404: the user does not exist.

### GET /logs

Activity logs: sign-ups, login success and failure with IP address and time, logouts and admin actions. Newest first.

Query (optional): `action` (for example `login_failed`).

Success (200):

```json
{
  "status": "success",
  "results": 1,
  "data": [
    { "id": 30, "user_id": 1, "action": "login_success", "details": "ali@example.com", "ip_address": "127.0.0.1", "created_at": "2026-12-09T10:05:00.000Z" }
  ]
}
```

Errors:
- 400: `action` is longer than 50 characters.
