const express = require('express');
const { getNotifications, markAsRead, markAllAsRead } = require('../controllers/notificationController');
const { verifySession } = require('../middlewares/authMiddlewares');

const notificationRouter = express.Router();

notificationRouter.get('/', verifySession, getNotifications);
// read-all must come before /:id/read so "read-all" is not taken as an id
notificationRouter.put('/read-all', verifySession, markAllAsRead);
notificationRouter.put('/:id/read', verifySession, markAsRead);

module.exports = notificationRouter;
