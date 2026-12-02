import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { createServer } from "http";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import User from "./models/User.js";
import Message from "./models/Message.js";

import connectDB from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import adminAiRoutes from "./routes/adminAiRoutes.js";

dotenv.config();

const app = express();

const httpServer = createServer(app);

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/admin-ai", adminAiRoutes);


// Connect Database
connectDB();

// Test API
app.get("/", (req, res) => {
  res.send("Employee Punch System API is running!");
});

// Initialize Socket.IO
const io = new Server(httpServer, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"],
  },
});

// Socket Authentication
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth.token;

    if (!token) {
      return next(new Error("Authentication required"));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id).select(
      "_id name email role"
    );

    if (!user) {
      return next(new Error("User not found"));
    }

    socket.user = user;

    next();
  } catch (error) {
    next(new Error("Invalid or expired token"));
  }
});

// Socket Connection
io.on("connection", (socket) => {
  console.log("User connected:", socket.user.name, socket.user.role);

  // Join personal room for private messaging
  socket.join(`user_${socket.user._id}`);

  // =====================================
  // GROUP CHAT
  // =====================================

  socket.on("sendMessage", async (data, callback) => {
    try {
      const messageText =
        typeof data?.message === "string"
          ? data.message.trim()
          : "";

      const attachments = Array.isArray(data?.attachments)
        ? data.attachments
        : [];

      // Validate message
      if (
        (!messageText && attachments.length === 0) ||
        messageText.length > 1000
      ) {
        return callback?.({
          success: false,
          message: "Message or attachment is required",
        });
      }

      // Save group message
      const newMessage = await Message.create({
        sender: socket.user._id,
        message: messageText,
        chatType: "group",
        attachments,
      });

      // Populate sender details
      const savedMessage = await Message.findById(newMessage._id)
        .populate("sender", "name email role");

      // Broadcast to company group
      io.emit("receiveMessage", savedMessage);

      callback?.({
        success: true,
      });

    } catch (error) {
      console.error("Group chat message error:", error);

      callback?.({
        success: false,
        message: "Failed to send group message",
      });
    }
  });

  // =====================================
  // PRIVATE CHAT
  // =====================================

  socket.on("sendPrivateMessage", async (data, callback) => {
    try {
      const { receiverId } = data;

      const messageText =
        typeof data?.message === "string"
          ? data.message.trim()
          : "";

      const attachments = Array.isArray(data?.attachments)
        ? data.attachments
        : [];

      // Check user role
      if (!["admin", "employee"].includes(socket.user.role)) {
        return callback?.({
          success: false,
          message: "Access denied",
        });
      }

      // Validate receiver and message
      if (
        typeof receiverId !== "string" ||
        !mongoose.Types.ObjectId.isValid(receiverId) ||
        (!messageText && attachments.length === 0) ||
        messageText.length > 1000
      ) {
        return callback?.({
          success: false,
          message: "Invalid receiver or message",
        });
      }

      // Prevent self messaging
      if (String(socket.user._id) === receiverId) {
        return callback?.({
          success: false,
          message: "You cannot send a private message to yourself",
        });
      }

      // Verify receiver role
      const receiver = await User.findOne({
        _id: receiverId,
        role: socket.user.role === "admin" ? "employee" : "admin",
      });

      if (!receiver) {
        return callback?.({
          success: false,
          message: "Receiver not found or not authorized",
        });
      }

      // Generate conversation ID
      const conversationId = [
        String(socket.user._id),
        String(receiver._id),
      ]
        .sort()
        .join("_");

      // Save private message with attachments
      const newMessage = await Message.create({
        sender: socket.user._id,
        receiver: receiver._id,
        message: messageText,
        chatType: "private",
        conversationId,
        attachments,
      });

      // Populate sender and receiver details
      const savedMessage = await Message.findById(newMessage._id)
        .populate("sender", "name email role")
        .populate("receiver", "name email role");

      // Deliver only to sender and receiver
      io.to(`user_${socket.user._id}`).emit(
        "receivePrivateMessage",
        savedMessage
      );

      io.to(`user_${receiver._id}`).emit(
        "receivePrivateMessage",
        savedMessage
      );

      callback?.({
        success: true,
      });

    } catch (error) {
      console.error("Private message error:", error);

      callback?.({
        success: false,
        message: "Failed to send private message",
      });
    }
  });

  // Disconnect
  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.user.name);
  });
});

// Start Server
const PORT = process.env.PORT || 5000;

httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
