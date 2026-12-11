const express = require('express');
const { getCategories, createCategory, renameCategory, deleteCategory } = require('../controllers/categoryController');
const { verifySession, verifyAdmin } = require('../middlewares/authMiddlewares');

const categoryRouter = express.Router();

// Any logged in user can read the list
categoryRouter.get('/', verifySession, getCategories);

// Only admins change the list
categoryRouter.post('/', verifySession, verifyAdmin, createCategory);
categoryRouter.put('/:id', verifySession, verifyAdmin, renameCategory);
categoryRouter.delete('/:id', verifySession, verifyAdmin, deleteCategory);

module.exports = categoryRouter;
