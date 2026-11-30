import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import Message from "../models/Message.js";
import upload from "../middleware/upload.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/", authMiddleware, upload.single("file"), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a file",
      });
    }

    res.status(200).json({
      success: true,
      message: "File uploaded successfully",
      file: {
        filename: req.file.filename,
        originalName: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size,
        path: `/uploads/${req.file.filename}`,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "File upload failed",
    });
  }
});

router.get("/:filename", authMiddleware, async (req, res) => {
  const { filename } = req.params;

  if (!/^[\w.-]+$/.test(filename) || filename === "." || filename === "..") {
    return res.status(400).json({
      success: false,
      message: "Invalid attachment filename",
    });
  }

  try {
    const message = await Message.findOne({
      "attachments.filename": filename,
      $or: [
        { chatType: "group" },
        { chatType: "private", sender: req.userId },
        { chatType: "private", receiver: req.userId },
      ],
    })
      .select("attachments")
      .lean();

    const attachment = message?.attachments?.find(
      (item) => item.filename === filename
    );

    if (!attachment) {
      return res.status(404).json({
        success: false,
        message: "Attachment not found",
      });
    }

    const uploadsDirectory = path.resolve(process.cwd(), "uploads");
    const filePath = path.resolve(uploadsDirectory, filename);
    if (!filePath.startsWith(`${uploadsDirectory}${path.sep}`)) {
      return res.status(400).json({
        success: false,
        message: "Invalid attachment filename",
      });
    }

    let fileStat;
    try {
      fileStat = await fs.stat(filePath);
    } catch (error) {
      if (error.code === "ENOENT") {
        return res.status(404).json({
          success: false,
          message: "Attachment file is unavailable",
        });
      }
      throw error;
    }

    if (!fileStat.isFile()) {
      return res.status(404).json({
        success: false,
        message: "Attachment file is unavailable",
      });
    }

    const downloadName = path.basename(
      attachment.originalName.replace(/[\\/]/g, "/")
    );
    res.set("Cache-Control", "private, no-store");
    return res.download(filePath, downloadName, (error) => {
      if (error && res.headersSent) {
        res.destroy(error);
      } else if (error) {
        res.status(error.statusCode === 404 ? 404 : 500).json({
          success: false,
          message: "Unable to download attachment",
        });
      }
    });
  } catch (error) {
    console.error("Attachment download error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to download attachment",
    });
  }
});

export default router;
