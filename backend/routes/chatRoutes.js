import express from "express";
import {
  getChatHistory,
  getUnreadChatCount,
  markChatRead,
  getPrivateMessages
} from "../controllers/chatController.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/history", authMiddleware, getChatHistory);
router.get("/unread-count", authMiddleware, getUnreadChatCount);
router.post("/mark-read", authMiddleware, markChatRead);
router.get("/private/:otherUserId", authMiddleware, getPrivateMessages);

export default router;
