import express from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import adminMiddleware from '../middleware/adminMiddleware.js';
import { createEmployee , getMonthlyAttendance , getAllEmployees } from '../controllers/adminController.js';

const router = express.Router();

// Only Admin can create employees
router.post(
    '/create-employee',
    authMiddleware,
    adminMiddleware,
    createEmployee
);

// Only Admin can view monthly attendance
router.get(
    '/monthly-attendance',
    authMiddleware,
    adminMiddleware,
    getMonthlyAttendance
);
// total no of employees
router.get(
    '/employees',
    authMiddleware,
    adminMiddleware,
    getAllEmployees
);

export default router;
