const express = require('express');
const router = express.Router();
const { getDashboardData } = require('./controller/controller');

// GET /api/dashboard - Get all dashboard data
router.get('/', getDashboardData);

module.exports = router;