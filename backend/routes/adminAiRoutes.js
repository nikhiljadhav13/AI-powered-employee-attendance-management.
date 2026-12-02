import express from "express";
import { chatWithAdminAI } from "../controllers/adminAiController.js";
import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";

const router = express.Router();

router.post("/chat",authMiddleware, adminMiddleware, chatWithAdminAI);

export default router;