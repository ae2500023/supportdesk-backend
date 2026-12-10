const express = require('express');
const { createTicket } = require('../controllers/ticketController');
const { verifySession } = require('../middlewares/authMiddlewares');

const ticketRouter = express.Router();

// Only logged in users reach the controller, which then checks the role
ticketRouter.post('/', verifySession, createTicket);

module.exports = ticketRouter;
