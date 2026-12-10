const express = require('express');
const { getProfile, updateProfile } = require('../controllers/profileController');
const { verifySession } = require('../middlewares/authMiddlewares');

const profileRouter = express.Router();

// View my profile
profileRouter.get('/', verifySession, getProfile);

// Edit my username and email
profileRouter.put('/', verifySession, updateProfile);

module.exports = profileRouter;
