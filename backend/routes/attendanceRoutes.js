
import express from 'express';

import authMiddleware from '../middleware/authMiddleware.js';

import {
    punchIn,
    punchOut,
    getAttendanceStatus,
    getAttendanceHistory
} from '../controllers/attendanceController.js';

const router = express.Router();

router.post('/punch-in', authMiddleware, punchIn);

router.post('/punch-out', authMiddleware, punchOut);

router.get('/status', authMiddleware, getAttendanceStatus);

router.get('/history', authMiddleware, getAttendanceHistory);

export default router;
