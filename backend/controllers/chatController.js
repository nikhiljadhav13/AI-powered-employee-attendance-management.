import Message from "../models/Message.js";
import User from "../models/User.js";

export const getChatHistory = async (req, res) => {
  try {
    const messages = await Message.find()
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
