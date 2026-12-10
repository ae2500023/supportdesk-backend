const express = require('express');
const { getProfile, updateProfile, changePassword, updateTheme } = require('../controllers/profileController');
const { verifySession } = require('../middlewares/authMiddlewares');

const profileRouter = express.Router();

// View my profile
profileRouter.get('/', verifySession, getProfile);

// Edit my username and email
profileRouter.put('/', verifySession, updateProfile);
// Change my password (needs the current one)
profileRouter.put('/password', verifySession, changePassword);

// Save light or dark theme
profileRouter.put('/theme', verifySession, updateTheme);

module.exports = profileRouter;
