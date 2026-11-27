import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000
    },

    // Group message or private message
    chatType: {
      type: String,
      enum: ["group", "private"],
      default: "group"
    },

    // Receiver is required only for private messages
    receiver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: function () {
        return this.chatType === "private";
      }
    },

    // Identifies the private conversation
    conversationId: {
      type: String,
      default: null
    }
  },
  { timestamps: true }
);

// Index for faster private conversation history
messageSchema.index({ conversationId: 1, createdAt: 1 });

const Message = mongoose.model("Message", messageSchema);

export default Message;