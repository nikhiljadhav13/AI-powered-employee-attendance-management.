import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from "http";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "./models/User.js";
import Message from "./models/Message.js";

import connectDB from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import attendanceRoutes from './routes/attendanceRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import chatRoutes from "./routes/chatRoutes.js";

dotenv.config();

const app = express();

const httpServer = createServer(app);

// Middleware
app.use(cors());
app.use(express.json());

//Routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/admin', adminRoutes);
app.use("/api/chat", chatRoutes);

// connect DB
connectDB();

// Test API
app.get('/', (req, res) => {
    res.send('Employee Punch System API is running!');
});

// Initialize socket.io
const io = new Server(httpServer, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"]
  }
});


io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth.token;

    if (!token) {
      return next(new Error("Authentication required"));
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    const user = await User.findById(decoded.id)
      .select("_id name email role");

    if (!user) {
      return next(new Error("User not found"));
    }

    socket.user = user;

    next();

  } catch (error) {
    next(new Error("Invalid or expired token"));
  }
});


io.on("connection", (socket) => {

  // Join a personal room for private messaging
socket.join(`user_${socket.user._id}`);

socket.on("sendMessage", async (data, callback) => {
  try {
    const messageText = data?.message?.trim();

    if (!messageText || messageText.length > 1000) {
      return callback?.({
        success: false,
        message: "Message must contain 1-1000 characters"
      });
    }

    // Save message in MongoDB
    const newMessage = await Message.create({
      sender: socket.user._id,
      message: messageText
    });

    // Fetch sender details
    const savedMessage = await Message.findById(newMessage._id)
      .populate("sender", "name email role");

    // Broadcast to all connected users
    io.emit("receiveMessage", savedMessage);

    callback?.({
      success: true
    });

  } catch (error) {
    console.error("Chat message error:", error);

    callback?.({
      success: false,
      message: "Failed to send message"
    });
  }
});

socket.on("sendPrivateMessage", async (data, callback) => {
    try {
        const receiverId = data?.receiverId;
        const message = data?.message;

        const messageText =
            typeof message === "string" ? message.trim() : "";

        if (!["admin", "employee"].includes(socket.user.role)) {
            if (typeof callback === "function") {
                callback({
                    success: false,
                    message: "Access denied"
                });
            }
            return;
        }

        if (
            typeof receiverId !== "string" ||
            !mongoose.Types.ObjectId.isValid(receiverId) ||
            !messageText ||
            messageText.length > 1000
        ) {
            if (typeof callback === "function") {
                callback({
                    success: false,
                    message: "Invalid receiver or message"
                });
            }
            return;
        }

        if (String(socket.user._id) === receiverId) {
            if (typeof callback === "function") {
                callback({
                    success: false,
                    message: "You cannot send a private message to yourself"
                });
            }
            return;
        }

        const receiver = await User.findOne({
            _id: receiverId,
            role: socket.user.role === "admin" ? "employee" : "admin"
        });

        if (!receiver) {
            if (typeof callback === "function") {
                callback({
                    success: false,
                    message: "Receiver not found or not authorized"
                });
            }
            return;
        }

        const conversationId = [
            String(socket.user._id),
            String(receiver._id)
        ].sort().join("_");

        const newMessage = await Message.create({
            sender: socket.user._id,
            receiver: receiver._id,
            message: messageText,
            chatType: "private",
            conversationId
        });

        const savedMessage = await Message.findById(newMessage._id)
            .populate("sender", "name email role")
            .populate("receiver", "name email role");

        io.to(`user_${socket.user._id}`).emit(
            "receivePrivateMessage",
            savedMessage
        );
        io.to(`user_${receiver._id}`).emit(
            "receivePrivateMessage",
            savedMessage
        );

        if (typeof callback === "function") {
            callback({ success: true });
        }
    } catch (error) {
        console.error("Private message error:", error);

        if (typeof callback === "function") {
            callback({
                success: false,
                message: "Failed to send private message"
            });
        }
    }
});
  console.log("User connected:", socket.user.name , socket.user.role);

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.name);
  });
});

// Server
const PORT = process.env.PORT || 5000;

httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

