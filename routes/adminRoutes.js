const express = require('express');
const { getDashboardStats } = require('../controllers/adminController');
const { verifySession, verifyAdmin } = require('../middlewares/authMiddlewares');

const adminRouter = express.Router();

// verifySession first, then verifyAdmin, like verifyToken then verifyAdmin in the course
adminRouter.get('/stats', verifySession, verifyAdmin, getDashboardStats);

module.exports = adminRouter;
