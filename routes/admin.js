const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authenticate } = require('../middleware/auth');
const { isAdmin } = require('../middleware/admin');

// Product management
router.post('/products', authenticate, isAdmin, adminController.createProduct);
router.put('/products/:id', authenticate, isAdmin, adminController.updateProduct);
router.delete('/products/:id', authenticate, isAdmin, adminController.deleteProduct);

// Order management
router.get('/orders', authenticate, isAdmin, adminController.getAllOrders);
router.put('/orders/:id/status', authenticate, isAdmin, adminController.updateOrderStatus);

// User management
router.get('/users', authenticate, isAdmin, adminController.getAllUsers);

// Dashboard
router.get('/dashboard', authenticate, isAdmin, adminController.getDashboardStats);

module.exports = router;
