import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import Message from "../models/Message.js";
import uploadRoutes from "../routes/uploadRoutes.js";

const adminId = "64a000000000000000000001";
const receiverId = "64a000000000000000000002";
const otherEmployeeId = "64a000000000000000000003";

test("private attachment downloads are limited to conversation participants", async () => {
  const originalFindOne = Message.findOne;
  const originalSecret = process.env.JWT_SECRET;
  const secret = "attachment-download-test-secret";
  const filename = `${randomUUID()}.txt`;
  const uploadsDirectory = path.resolve(process.cwd(), "uploads");
  const filePath = path.join(uploadsDirectory, filename);
  const contents = "private attachment";
  const privateMessage = {
    chatType: "private",
    sender: adminId,
    receiver: receiverId,
    attachments: [{
      filename,
      originalName: "secure-report.txt",
      mimetype: "text/plain",
      size: Buffer.byteLength(contents),
      path: `/uploads/${filename}`
    }]
  };
  let receivedQuery;

  await fs.mkdir(uploadsDirectory, { recursive: true });
  await fs.writeFile(filePath, contents);
  process.env.JWT_SECRET = secret;
  Message.findOne = (query) => {
    receivedQuery = query;
    const matchesPrivateMessage = query.$or.some((filter) =>
      filter.chatType === "private" &&
      (!filter.sender || String(filter.sender) === privateMessage.sender) &&
      (!filter.receiver || String(filter.receiver) === privateMessage.receiver)
    );

    return {
      select() {
        return this;
      },
      async lean() {
        return matchesPrivateMessage ? privateMessage : null;
      }
    };
  };

  const app = express();
  app.use("/api/uploads", uploadRoutes);
  const server = createServer(app);

  try {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    const url = `http://127.0.0.1:${address.port}/api/uploads/${filename}`;

    const receiverResponse = await fetch(url, {
      headers: {
        Authorization: `Bearer ${jwt.sign({ id: receiverId, role: "employee" }, secret)}`
      }
    });

    assert.equal(receiverResponse.status, 200);
    assert.equal(await receiverResponse.text(), contents);
    assert.match(receiverResponse.headers.get("content-disposition"), /attachment/i);
    assert.deepEqual(receivedQuery.$or, [
      { chatType: "group" },
      { chatType: "private", sender: receiverId },
      { chatType: "private", receiver: receiverId }
    ]);

    const unauthorizedResponse = await fetch(url, {
      headers: {
        Authorization: `Bearer ${jwt.sign({ id: otherEmployeeId, role: "employee" }, secret)}`
      }
    });

    assert.equal(unauthorizedResponse.status, 404);
    assert.deepEqual(await unauthorizedResponse.json(), {
      success: false,
      message: "Attachment not found"
    });
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    await fs.rm(filePath, { force: true });
    Message.findOne = originalFindOne;
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  }
});
