const express = require('express');
const { getLogs } = require('../controllers/logController');
const { verifySession, verifyAdmin } = require('../middlewares/authMiddlewares');

const logRouter = express.Router();

logRouter.get('/', verifySession, verifyAdmin, getLogs);

module.exports = logRouter;
