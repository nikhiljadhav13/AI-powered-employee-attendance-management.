import mongoose from "mongoose";
import Message from "../models/Message.js";
import User from "../models/User.js";

export const getChatHistory = async (req, res) => {
  try {
    const messages = await Message.find({
      $or: [
        { chatType: "group" },
        { chatType: { $exists: false } }
      ]
    })
      .populate("sender", "name email role")
      .sort({ createdAt: 1 });

    res.status(200).json({
      success: true,
      messages
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch chat history",
      error: error.message
    });
  }
};

export const getUnreadChatCount = async (req, res) => {
  try {
    const user = await User.findById(req.userId)
      .select("_id lastChatReadAt createdAt")
      .lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    const unreadCount = await Message.countDocuments({
      sender: { $ne: user._id },
      createdAt: { $gt: user.lastChatReadAt || user.createdAt || new Date(0) }
    });

    return res.status(200).json({
      success: true,
      unreadCount
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve unread chat count"
    });
  }
};

export const markChatRead = async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.userId,
      { $set: { lastChatReadAt: new Date() } },
      { new: true, runValidators: true }
    ).select("_id lastChatReadAt");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    return res.status(200).json({
      success: true,
      unreadCount: 0,
      lastChatReadAt: user.lastChatReadAt
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Failed to mark chat messages as read"
    });
  }
};

export const getPrivateMessages = async (req, res) => {
  try {
    const { otherUserId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(otherUserId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID"
      });
    }

    let adminId = "";
    let employeeId = "";

    if (req.userRole === "employee") {
      const employee = await User.findOne({
        _id: req.userId,
        role: "employee"
      }).select("_id").lean();

      if (!employee) {
        return res.status(404).json({
          success: false,
          message: "Employee not found"
        });
      }

      let admin = await User.findOne({
        _id: otherUserId,
        role: "admin"
      }).select("_id").lean();

      if (!admin && String(req.userId) === String(otherUserId)) {
        admin = await User.findOne({ role: "admin" }).select("_id").lean();
      }

      if (!admin) {
        const otherUser = await User.findById(otherUserId).select("role").lean();
        if (!otherUser) {
          return res.status(404).json({
            success: false,
            message: "Administrator not found"
          });
        }
        return res.status(403).json({
          success: false,
          message: "Employees can only access an administrator conversation"
        });
      }

      adminId = String(admin._id);
      employeeId = String(employee._id);
    } else if (req.userRole === "admin") {
      const employee = await User.findOne({
        _id: otherUserId,
        role: "employee"
      }).select("_id").lean();

      if (!employee) {
        const otherUser = await User.findById(otherUserId).select("role").lean();
        if (!otherUser) {
          return res.status(404).json({
            success: false,
            message: "Employee not found"
          });
        }
        return res.status(403).json({
          success: false,
          message: "Administrators can only access employee conversations"
        });
      }

      adminId = String(req.userId);
      employeeId = String(employee._id);
    } else {
      return res.status(403).json({
        success: false,
        message: "Access denied"
      });
    }

    const conversationId = [adminId, employeeId]
      .sort()
      .join("_");

    const messages = await Message.find({
      chatType: "private",
      conversationId
    })
      .populate("sender", "name email role")
      .populate("receiver", "name email role")
      .sort({ createdAt: 1 });

    res.status(200).json({
      success: true,
      adminId,
      messages
    });

  } catch (error) {
    if (error instanceof mongoose.Error.CastError) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID"
      });
    }

    res.status(500).json({
      success: false,
      message: "Failed to fetch private messages",
      error: error.message
    });
  }
};