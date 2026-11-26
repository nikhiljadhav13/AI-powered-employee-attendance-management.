import express from 'express';
import { loginEmployee } from '../controllers/authController.js';

const router = express.Router();

// POST - Employee Login
router.post('/login', loginEmployee)

export default router;