const { db } = require('../db');
const { STATUSES, PRIORITIES, canSeeTicket } = require('../utils/ticketRules');
const { logActivity } = require('../utils/activityLog');
const { createNotification } = require('../utils/notify');

// A customer opens a new support ticket
const createTicket = async (req, res) => {
    // Only customers (role 'user') open tickets, agents and admins answer them
    if (req.user.role !== 'user') {
        return res.status(403).json({ message: 'Only customers can open tickets' });
    }

    // req.body is undefined when no JSON is sent, so fall back to an empty object
    const { title, description, priority, categoryId } = req.body || {};

    if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 150) {
        return res.status(400).json({ message: 'Title must be between 3 and 150 characters' });
    }
    const cleanTitle = title.trim();

    if (typeof description !== 'string' || description.trim().length < 1 || description.trim().length > 5000) {
        return res.status(400).json({ message: 'Description must be between 1 and 5000 characters' });
    }
    const cleanDescription = description.trim();

    // Medium is the default when the form sends no priority
    let cleanPriority = 'Medium';
    if (priority !== undefined && priority !== null && priority !== '') {
        if (!PRIORITIES.includes(priority)) {
            return res.status(400).json({ message: 'Priority must be one of: ' + PRIORITIES.join(', ') });
        }
        cleanPriority = priority;
    }

    try {
        // The category is optional, but if it is sent it must really exist
        let cleanCategoryId = null;
        if (categoryId !== undefined && categoryId !== null && categoryId !== '') {
            const id = Number(categoryId);
            if (!Number.isSafeInteger(id) || id <= 0) {
                return res.status(400).json({ message: 'Unknown category' });
            }

            const [categories] = await db.query('SELECT ID FROM CATEGORIES WHERE ID = ?', [id]);
            if (categories.length === 0) {
                return res.status(400).json({ message: 'Unknown category' });
            }
            cleanCategoryId = id;
        }

        // The owner comes from the session, never from the request body
        const query = `
            INSERT INTO TICKETS (USER_ID, CATEGORY_ID, TITLE, DESCRIPTION, PRIORITY)
            VALUES (?, ?, ?, ?, ?)
        `;
        const [result] = await db.query(query, [
            req.user.id,
            cleanCategoryId,
            cleanTitle,
            cleanDescription,
            cleanPriority
        ]);

        return res.status(201).json({
            message: 'Ticket created',
            data: { id: result.insertId }
        });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

// List tickets, the role decides which ones the user may see
const getTickets = async (req, res) => {
    const { search, status, priority, category } = req.query;

    // Check the filters first so a bad value never reaches the database
    if (status !== undefined && status !== '' && !STATUSES.includes(status)) {
        return res.status(400).json({ message: 'Status must be one of: ' + STATUSES.join(', ') });
    }
    if (priority !== undefined && priority !== '' && !PRIORITIES.includes(priority)) {
        return res.status(400).json({ message: 'Priority must be one of: ' + PRIORITIES.join(', ') });
    }

    let categoryId = null;
    if (category !== undefined && category !== '') {
        categoryId = Number(category);
        if (!Number.isSafeInteger(categoryId) || categoryId <= 0) {
            return res.status(400).json({ message: 'Category must be a positive number' });
        }
    }

    if (search !== undefined && typeof search !== 'string') {
        return res.status(400).json({ message: 'Search must be text' });
    }

    try {
        let query = `
            SELECT TICKETS.ID, TICKETS.TITLE, TICKETS.PRIORITY, TICKETS.STATUS,
                TICKETS.CREATED_AT, TICKETS.UPDATED_AT, TICKETS.CATEGORY_ID,
                CATEGORIES.NAME AS CATEGORY_NAME,
                CUSTOMER.USERNAME AS CUSTOMER_NAME,
                AGENT.USERNAME AS AGENT_NAME
            FROM TICKETS
            JOIN USERS AS CUSTOMER ON CUSTOMER.ID = TICKETS.USER_ID
            LEFT JOIN USERS AS AGENT ON AGENT.ID = TICKETS.ASSIGNED_TO
            LEFT JOIN CATEGORIES ON CATEGORIES.ID = TICKETS.CATEGORY_ID
            WHERE 1 = 1
        `;
        const params = [];

        // Customers see their own tickets, agents the assigned ones, admins everything
        if (req.user.role === 'user') {
            query += ' AND TICKETS.USER_ID = ?';
            params.push(req.user.id);
        } else if (req.user.role === 'agent') {
            query += ' AND TICKETS.ASSIGNED_TO = ?';
            params.push(req.user.id);
        }

        // The conditions are added to the string, but every value still goes through a ? placeholder
        if (search !== undefined && search.trim() !== '') {
            query += ' AND TICKETS.TITLE LIKE ?';
            params.push(`%${search.trim()}%`);
        }
        if (status !== undefined && status !== '') {
            query += ' AND TICKETS.STATUS = ?';
            params.push(status);
        }
        if (priority !== undefined && priority !== '') {
            query += ' AND TICKETS.PRIORITY = ?';
            params.push(priority);
        }
        if (categoryId !== null) {
            query += ' AND TICKETS.CATEGORY_ID = ?';
            params.push(categoryId);
        }

        // Most recently changed tickets first, the ID breaks ties inside the same second
        query += ' ORDER BY TICKETS.UPDATED_AT DESC, TICKETS.ID DESC';

        const [rows] = await db.query(query, params);

        return res.status(200).json({
            status: 'success',
            results: rows.length,
            data: rows
        });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

// Loads one ticket with the same JOINs as the list, other tasks can reuse this
const findTicket = async (id) => {
    const query = `
        SELECT TICKETS.ID, TICKETS.TITLE, TICKETS.DESCRIPTION, TICKETS.PRIORITY, TICKETS.STATUS,
            TICKETS.CREATED_AT, TICKETS.UPDATED_AT, TICKETS.CATEGORY_ID,
            TICKETS.USER_ID, TICKETS.ASSIGNED_TO,
            CATEGORIES.NAME AS CATEGORY_NAME,
            CUSTOMER.USERNAME AS CUSTOMER_NAME,
            AGENT.USERNAME AS AGENT_NAME
        FROM TICKETS
        JOIN USERS AS CUSTOMER ON CUSTOMER.ID = TICKETS.USER_ID
        LEFT JOIN USERS AS AGENT ON AGENT.ID = TICKETS.ASSIGNED_TO
        LEFT JOIN CATEGORIES ON CATEGORIES.ID = TICKETS.CATEGORY_ID
        WHERE TICKETS.ID = ?
    `;
    const [rows] = await db.query(query, [id]);
    return rows[0];
};

// Show one ticket with its conversation
const getTicketById = async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ message: 'Invalid ticket ID' });
    }

    try {
        const ticket = await findTicket(id);

        if (!ticket) {
            return res.status(404).json({ message: 'Ticket not found' });
        }

        // The role and owner check is done here, after the ticket is loaded
        if (!canSeeTicket(req.user, ticket)) {
            return res.status(403).json({ message: 'You cannot view this ticket' });
        }

        // Oldest reply first so the conversation reads from top to bottom
        const repliesQuery = `
            SELECT REPLIES.ID, REPLIES.MESSAGE, REPLIES.CREATED_AT, USERS.USERNAME, USERS.ROLE
            FROM REPLIES
            JOIN USERS ON USERS.ID = REPLIES.USER_ID
            WHERE REPLIES.TICKET_ID = ?
            ORDER BY REPLIES.CREATED_AT ASC, REPLIES.ID ASC
        `;
        const [replies] = await db.query(repliesQuery, [id]);

        return res.status(200).json({ data: { ticket, replies } });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

// A customer or staff member adds a reply to a ticket
const addReply = async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ message: 'Invalid ticket ID' });
    }

    const { message } = req.body || {};

    if (typeof message !== 'string' || message.trim().length < 1 || message.trim().length > 2000) {
        return res.status(400).json({ message: 'Message must be between 1 and 2000 characters' });
    }
    const cleanMessage = message.trim();

    try {
        const ticket = await findTicket(id);

        if (!ticket) {
            return res.status(404).json({ message: 'Ticket not found' });
        }

        // Same rule as viewing: only people who can see the ticket can reply to it
        if (!canSeeTicket(req.user, ticket)) {
            return res.status(403).json({ message: 'You cannot reply to this ticket' });
        }

        if (ticket.STATUS === 'Closed') {
            return res.status(400).json({ message: 'This ticket is closed' });
        }

        const [result] = await db.query(
            'INSERT INTO REPLIES (TICKET_ID, USER_ID, MESSAGE) VALUES (?, ?, ?)',
            [id, req.user.id, cleanMessage]
        );

        // Touch UPDATED_AT so the ticket moves to the top of the lists, which are sorted by it
        await db.query('UPDATE TICKETS SET UPDATED_AT = NOW() WHERE ID = ?', [id]);

        // Tell the other side, never the person who wrote the reply
        if (req.user.role === 'user') {
            await createNotification(ticket.ASSIGNED_TO, id, `New reply from the customer on ticket #${id}`);
        } else {
            await createNotification(ticket.USER_ID, id, `Support replied to your ticket #${id}`);
        }

        return res.status(201).json({
            message: 'Reply added',
            data: { id: result.insertId }
        });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

// Change the status of a ticket
const updateStatus = async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ message: 'Invalid ticket ID' });
    }

    const { status } = req.body || {};

    if (typeof status !== 'string' || !STATUSES.includes(status)) {
        return res.status(400).json({ message: 'Status must be one of: ' + STATUSES.join(', ') });
    }

    try {
        const ticket = await findTicket(id);

        if (!ticket) {
            return res.status(404).json({ message: 'Ticket not found' });
        }

        if (!canSeeTicket(req.user, ticket)) {
            return res.status(403).json({ message: 'You cannot change this ticket' });
        }

        // Customers can only close a ticket after it was resolved, staff can set any status
        if (req.user.role === 'user') {
            if (status !== 'Closed' || ticket.STATUS !== 'Resolved') {
                return res.status(403).json({ message: 'You can close a ticket once it is resolved' });
            }
        }

        if (ticket.STATUS === status) {
            return res.status(400).json({ message: 'Ticket already has this status' });
        }

        await db.query('UPDATE TICKETS SET STATUS = ? WHERE ID = ?', [status, id]);

        // Only staff changes are logged
        if (req.user.role !== 'user') {
            await logActivity(req.user.id, 'TICKET_STATUS', `Ticket #${id} set to ${status}`, req.ip);
        }

        // Staff changed it: tell the customer. The customer closed it: tell the assigned agent
        if (req.user.role === 'user') {
            await createNotification(ticket.ASSIGNED_TO, id, `Ticket #${id} is now ${status}`);
        } else {
            await createNotification(ticket.USER_ID, id, `Ticket #${id} is now ${status}`);
        }

        return res.status(200).json({
            message: 'Status updated',
            data: { id, status }
        });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

// Change the priority of a ticket, staff only (the route uses verifyStaff)
const updatePriority = async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ message: 'Invalid ticket ID' });
    }

    const { priority } = req.body || {};

    if (typeof priority !== 'string' || !PRIORITIES.includes(priority)) {
        return res.status(400).json({ message: 'Priority must be one of: ' + PRIORITIES.join(', ') });
    }

    try {
        const ticket = await findTicket(id);

        if (!ticket) {
            return res.status(404).json({ message: 'Ticket not found' });
        }

        if (!canSeeTicket(req.user, ticket)) {
            return res.status(403).json({ message: 'You cannot change this ticket' });
        }

        // Nothing to change, so no update, log row or notification
        if (ticket.PRIORITY === priority) {
            return res.status(400).json({ message: 'Ticket already has this priority' });
        }

        await db.query('UPDATE TICKETS SET PRIORITY = ? WHERE ID = ?', [priority, id]);

        await logActivity(req.user.id, 'TICKET_PRIORITY', `Ticket #${id} priority set to ${priority}`, req.ip);

        // Only staff reach this route, so the customer is the other person
        await createNotification(ticket.USER_ID, id, `Ticket #${id} priority is now ${priority}`);

        return res.status(200).json({
            message: 'Priority updated',
            data: { id, priority }
        });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

// Assign a ticket to a support agent or unassign it, admin only (the route uses verifyAdmin)
const assignTicket = async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ message: 'Invalid ticket ID' });
    }

    const { agentId } = req.body || {};

    // null means unassign, anything else must be a positive whole number
    if (agentId !== null && (!Number.isSafeInteger(agentId) || agentId <= 0)) {
        return res.status(400).json({ message: 'Choose an active support agent' });
    }

    try {
        // The user must exist, be an agent and still be active
        if (agentId !== null) {
            const [agents] = await db.query('SELECT ID, ROLE, IS_ACTIVE FROM USERS WHERE ID = ?', [agentId]);

            if (agents.length === 0 || agents[0].ROLE !== 'agent' || !agents[0].IS_ACTIVE) {
                return res.status(400).json({ message: 'Choose an active support agent' });
            }
        }

        const ticket = await findTicket(id);

        if (!ticket) {
            return res.status(404).json({ message: 'Ticket not found' });
        }

        // Refuse a request that changes nothing (null equals null when both are unassigned)
        if (ticket.ASSIGNED_TO === agentId) {
            if (agentId === null) {
                return res.status(400).json({ message: 'Ticket is already unassigned' });
            }
            return res.status(400).json({ message: 'Ticket is already assigned to this agent' });
        }

        // The customer could have been made an agent later, they must not work on their own ticket
        if (agentId !== null && agentId === ticket.USER_ID) {
            return res.status(400).json({ message: 'An agent cannot be assigned their own ticket' });
        }

        await db.query('UPDATE TICKETS SET ASSIGNED_TO = ? WHERE ID = ?', [agentId, id]);

        await logActivity(
            req.user.id,
            'TICKET_ASSIGNED',
            agentId ? `Ticket #${id} assigned to user #${agentId}` : `Ticket #${id} unassigned`,
            req.ip
        );

        // Only the new agent is told, unassigning notifies no one
        await createNotification(agentId, id, `Ticket #${id} was assigned to you`);

        return res.status(200).json({
            message: 'Ticket assigned',
            data: { id, agentId }
        });
    } catch (error) {
        return res.status(500).json({ message: 'Database error' });
    }
};

module.exports = {
    createTicket,
    getTickets,
    getTicketById,
    addReply,
    updateStatus,
    updatePriority,
    assignTicket,
    findTicket
};
