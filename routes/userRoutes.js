const express = require('express');
const { getUsers, changeUserRole, changeUserStatus } = require('../controllers/userController');
const { verifySession, verifyAdmin } = require('../middlewares/authMiddlewares');

const userRouter = express.Router();

// Everything here is admin only: verifySession first, then verifyAdmin
userRouter.get('/', verifySession, verifyAdmin, getUsers);
userRouter.put('/:id/role', verifySession, verifyAdmin, changeUserRole);
userRouter.put('/:id/status', verifySession, verifyAdmin, changeUserStatus);

module.exports = userRouter;
