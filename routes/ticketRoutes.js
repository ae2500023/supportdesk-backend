const express = require('express');
const { createTicket, getTickets, getTicketById, addReply } = require('../controllers/ticketController');
const { verifySession } = require('../middlewares/authMiddlewares');

const ticketRouter = express.Router();

// Only logged in users reach the controller, which then checks the role
ticketRouter.post('/', verifySession, createTicket);
ticketRouter.get('/', verifySession, getTickets);
ticketRouter.get('/:id', verifySession, getTicketById);
ticketRouter.post('/:id/replies', verifySession, addReply);

module.exports = ticketRouter;
