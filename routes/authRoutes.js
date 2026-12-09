const express = require('express');
const rateLimit = require('express-rate-limit');
const { registerUser, loginUser, getMe, logoutUser } = require('../controllers/authController');
const { verifySession } = require('../middlewares/authMiddlewares');

const authRouter = express.Router();

// Slows down password guessing: 10 tries per IP every 15 minutes
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { message: 'Too many attempts, please try again in 15 minutes.' }
});

// Register a new user
authRouter.post('/register', authLimiter, registerUser);

// Log in (rememberMe in the body makes the session last 30 days)
authRouter.post('/login', authLimiter, loginUser);

// Who is logged in right now
authRouter.get('/me', verifySession, getMe);

// Log out (deletes the session row)
authRouter.post('/logout', verifySession, logoutUser);

module.exports = authRouter;
