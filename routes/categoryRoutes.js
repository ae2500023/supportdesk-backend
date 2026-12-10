const express = require('express');
const { getCategories } = require('../controllers/categoryController');
const { verifySession } = require('../middlewares/authMiddlewares');

const categoryRouter = express.Router();

// Any logged in user can read the list
categoryRouter.get('/', verifySession, getCategories);

module.exports = categoryRouter;
