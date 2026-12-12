# SupportDesk database design

The database is MySQL. All tables are created when the server starts, with `CREATE TABLE IF NOT EXISTS`. Table and column names are in upper case. Passwords are never stored as plain text: `USERS.PASSWORD` holds a bcrypt hash (cost 12).

On the first start the server also adds the default categories (General, Account, Billing, Technical) and one admin account from `ADMIN_USERNAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`, if no admin exists yet.

## USERS

One row per account. Customers, agents and admins are all in this table.

| Column | Type | Constraints | Meaning |
| --- | --- | --- | --- |
| ID | INT | primary key, auto increment | User id |
| USERNAME | VARCHAR(100) | not null | Display name |
| EMAIL | VARCHAR(255) | unique, not null | Login name |
| PASSWORD | VARCHAR(255) | not null | bcrypt hash of the password |
| ROLE | ENUM('user','agent','admin') | not null, default 'user' | What the account may do |
| IS_ACTIVE | BOOLEAN | not null, default true | False means the account is deactivated and cannot log in |
| THEME | ENUM('light','dark') | not null, default 'light' | Saved theme choice |
| CREATED_AT | DATETIME | default current timestamp | When the account was created |

## SESSIONS

One row per logged in browser. The `sid` cookie holds the ID of a row.

| Column | Type | Constraints | Meaning |
| --- | --- | --- | --- |
| ID | VARCHAR(64) | primary key | Random session ID (32 random bytes as hex) |
| USER_ID | INT | not null, foreign key to USERS(ID) | Who is logged in |
| REMEMBER_ME | BOOLEAN | not null, default false | True if "remember me" was ticked |
| EXPIRES_AT | DATETIME | not null | 30 days after login with remember me, otherwise 1 day |
| CREATED_AT | DATETIME | default current timestamp | When the session started |

## CATEGORIES

Ticket categories that the admin manages.

| Column | Type | Constraints | Meaning |
| --- | --- | --- | --- |
| ID | INT | primary key, auto increment | Category id |
| NAME | VARCHAR(100) | unique, not null | Category name |
| CREATED_AT | DATETIME | default current timestamp | When it was added |

## TICKETS

One row per support ticket.

| Column | Type | Constraints | Meaning |
| --- | --- | --- | --- |
| ID | INT | primary key, auto increment | Ticket id |
| USER_ID | INT | not null, foreign key to USERS(ID) | The customer who created the ticket |
| CATEGORY_ID | INT | null, foreign key to CATEGORIES(ID) | Category of the ticket |
| ASSIGNED_TO | INT | null, foreign key to USERS(ID) | The agent who handles the ticket |
| TITLE | VARCHAR(150) | not null | Short title |
| DESCRIPTION | TEXT | not null | Full problem description |
| PRIORITY | ENUM('Low','Medium','High','Urgent') | not null, default 'Medium' | How urgent the ticket is |
| STATUS | ENUM('Open','In Progress','Resolved','Closed') | not null, default 'Open' | Where the ticket is in its life |
| CREATED_AT | DATETIME | default current timestamp | When it was created |
| UPDATED_AT | DATETIME | default current timestamp, on update current timestamp | When it last changed |

## REPLIES

The conversation inside a ticket.

| Column | Type | Constraints | Meaning |
| --- | --- | --- | --- |
| ID | INT | primary key, auto increment | Reply id |
| TICKET_ID | INT | not null, foreign key to TICKETS(ID) | The ticket it belongs to |
| USER_ID | INT | not null, foreign key to USERS(ID) | Who wrote it |
| MESSAGE | TEXT | not null | The text of the reply |
| CREATED_AT | DATETIME | default current timestamp | When it was written |

## NOTIFICATIONS

Messages for a user, for example a new reply or a status change. Pages check for new ones with polling.

| Column | Type | Constraints | Meaning |
| --- | --- | --- | --- |
| ID | INT | primary key, auto increment | Notification id |
| USER_ID | INT | not null, foreign key to USERS(ID) | Who receives it |
| TICKET_ID | INT | null, foreign key to TICKETS(ID) | The ticket it is about |
| MESSAGE | VARCHAR(255) | not null | Text shown to the user |
| IS_READ | BOOLEAN | not null, default false | True once the user has seen it |
| CREATED_AT | DATETIME | default current timestamp | When it was created |

## ACTIVITY_LOGS

A record of important events for the admin: sign-ups, logins, logouts and admin actions.

| Column | Type | Constraints | Meaning |
| --- | --- | --- | --- |
| ID | INT | primary key, auto increment | Log id |
| USER_ID | INT | null, foreign key to USERS(ID) | Who did it (empty for a failed login with an unknown email) |
| ACTION | VARCHAR(50) | not null | What happened, for example `LOGIN_FAILED` |
| DETAILS | VARCHAR(255) | null | Extra text |
| IP_ADDRESS | VARCHAR(45) | null | IP address of the request |
| CREATED_AT | DATETIME | default current timestamp | When it happened |

## Relationships and delete rules

| Child column | Parent | On delete | Why |
| --- | --- | --- | --- |
| SESSIONS.USER_ID | USERS(ID) | CASCADE | Deleting a user removes their sessions |
| TICKETS.USER_ID | USERS(ID) | no action (blocks the delete) | Tickets must not lose their owner |
| TICKETS.CATEGORY_ID | CATEGORIES(ID) | SET NULL | Deleting a category keeps the tickets |
| TICKETS.ASSIGNED_TO | USERS(ID) | SET NULL | A ticket becomes unassigned if the agent is removed. The app also unassigns open tickets when an agent is deactivated or loses the agent role |
| REPLIES.TICKET_ID | TICKETS(ID) | CASCADE | Deleting a ticket removes its replies |
| REPLIES.USER_ID | USERS(ID) | no action (blocks the delete) | Replies must not lose their author |
| NOTIFICATIONS.USER_ID | USERS(ID) | CASCADE | Notifications go with the user |
| NOTIFICATIONS.TICKET_ID | TICKETS(ID) | CASCADE | Notifications go with the ticket |
| ACTIVITY_LOGS.USER_ID | USERS(ID) | SET NULL | The log stays after a user is removed |

Relationships in words: one user has many sessions, many tickets (as customer), many replies and many notifications. A category has many tickets. A ticket has many replies and many notifications. An agent can be assigned to many tickets.

In practice users are deactivated with `IS_ACTIVE` and not deleted, so the delete rules above rarely run.

## Ticket status flow

A new ticket starts as Open. The normal flow is:

Open, then In Progress, then Resolved, then Closed.

Agents and admins can change the status. A customer can only close their own ticket once it is Resolved.

## Entity relationship diagram

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : has
    USERS ||--o{ TICKETS : creates
    USERS ||--o{ TICKETS : "is assigned"
    USERS ||--o{ REPLIES : writes
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ ACTIVITY_LOGS : causes
    CATEGORIES ||--o{ TICKETS : groups
    TICKETS ||--o{ REPLIES : has
    TICKETS ||--o{ NOTIFICATIONS : triggers

    USERS {
        int ID PK
        varchar USERNAME
        varchar EMAIL UK
        varchar PASSWORD
        enum ROLE
        boolean IS_ACTIVE
        enum THEME
        datetime CREATED_AT
    }
    SESSIONS {
        varchar ID PK
        int USER_ID FK
        boolean REMEMBER_ME
        datetime EXPIRES_AT
        datetime CREATED_AT
    }
    CATEGORIES {
        int ID PK
        varchar NAME UK
        datetime CREATED_AT
    }
    TICKETS {
        int ID PK
        int USER_ID FK
        int CATEGORY_ID FK
        int ASSIGNED_TO FK
        varchar TITLE
        text DESCRIPTION
        enum PRIORITY
        enum STATUS
        datetime CREATED_AT
        datetime UPDATED_AT
    }
    REPLIES {
        int ID PK
        int TICKET_ID FK
        int USER_ID FK
        text MESSAGE
        datetime CREATED_AT
    }
    NOTIFICATIONS {
        int ID PK
        int USER_ID FK
        int TICKET_ID FK
        varchar MESSAGE
        boolean IS_READ
        datetime CREATED_AT
    }
    ACTIVITY_LOGS {
        int ID PK
        int USER_ID FK
        varchar ACTION
        varchar DETAILS
        varchar IP_ADDRESS
        datetime CREATED_AT
    }
```
