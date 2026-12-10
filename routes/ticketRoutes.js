const express = require('express');
const { createTicket, getTickets, getTicketById, addReply, updateStatus, updatePriority, assignTicket } = require('../controllers/ticketController');
const { verifySession, verifyStaff, verifyAdmin } = require('../middlewares/authMiddlewares');

const ticketRouter = express.Router();

// Only logged in users reach the controller, which then checks the role
ticketRouter.post('/', verifySession, createTicket);
ticketRouter.get('/', verifySession, getTickets);
ticketRouter.get('/:id', verifySession, getTicketById);
ticketRouter.post('/:id/replies', verifySession, addReply);
ticketRouter.put('/:id/status', verifySession, updateStatus);
ticketRouter.put('/:id/priority', verifySession, verifyStaff, updatePriority);
ticketRouter.put('/:id/assign', verifySession, verifyAdmin, assignTicket);

module.exports = ticketRouter;
