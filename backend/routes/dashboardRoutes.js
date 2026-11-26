import express from 'express';

import authMiddleware from '../middleware/authMiddleware.js';

import {getEmployeeDashboard} from '../controllers/dashboardController.js';

const router = express.Router();

// Protected dashboard route
router.get('/', authMiddleware, getEmployeeDashboard );

export default router;