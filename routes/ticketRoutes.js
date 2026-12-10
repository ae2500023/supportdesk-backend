const express = require('express');
const { createTicket, getTickets, getTicketById } = require('../controllers/ticketController');
const { verifySession } = require('../middlewares/authMiddlewares');

const ticketRouter = express.Router();

// Only logged in users reach the controller, which then checks the role
ticketRouter.post('/', verifySession, createTicket);
ticketRouter.get('/', verifySession, getTickets);
ticketRouter.get('/:id', verifySession, getTicketById);

module.exports = ticketRouter;
