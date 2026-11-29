import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";
import Message from "../models/Message.js";
import User from "../models/User.js";
import { getChatHistory, getPrivateMessages } from "../controllers/chatController.js";
import authMiddleware from "../middleware/authMiddleware.js";

const adminId = "64a000000000000000000001";
const employeeId = "64a000000000000000000002";
const otherEmployeeId = "64a000000000000000000003";

const makeQuery = (value) => ({
  select() {
    return this;
  },
  async lean() {
    return value;
  }
});

const makeResponse = () => ({
  statusCode: 200,
  body: null,
  status(statusCode) {
    this.statusCode = statusCode;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  }
});

const withModelStubs = async (stubs, run) => {
  const originals = {
    userFindOne: User.findOne,
    userFindById: User.findById,
    messageFind: Message.find
  };

  Object.assign(User, {
    findOne: stubs.userFindOne || originals.userFindOne,
    findById: stubs.userFindById || originals.userFindById
  });
  if (stubs.messageFind) Message.find = stubs.messageFind;

  try {
    await run();
  } finally {
    User.findOne = originals.userFindOne;
    User.findById = originals.userFindById;
    Message.find = originals.messageFind;
  }
};

const makeMessageQuery = (messages, onQuery = () => {}) => (query) => {
  onQuery(query);
  return {
    populate() {
      return this;
    },
    async sort() {
      return messages;
    }
  };
};

test("Admin and Employee retrieve the same private conversation by the other user's ID", async () => {
  const conversationIds = [];
  const messages = [{ _id: "saved-message" }];

  await withModelStubs({
    userFindOne: (filter) => {
      if (filter.role === "employee" && String(filter._id) === employeeId) {
        return makeQuery({ _id: employeeId });
      }
      if (filter.role === "admin" && String(filter._id) === adminId) {
        return makeQuery({ _id: adminId });
      }
      return makeQuery(null);
    },
    messageFind: makeMessageQuery(messages, (query) => {
      if (query.chatType === "private") conversationIds.push(query.conversationId);
    })
  }, async () => {
    const adminResponse = makeResponse();
    await getPrivateMessages(
      { params: { otherUserId: employeeId }, userId: adminId, userRole: "admin" },
      adminResponse
    );

    const employeeResponse = makeResponse();
    await getPrivateMessages(
      { params: { otherUserId: adminId }, userId: employeeId, userRole: "employee" },
      employeeResponse
    );

    assert.equal(adminResponse.statusCode, 200);
    assert.equal(employeeResponse.statusCode, 200);
    assert.deepEqual(conversationIds, [`${adminId}_${employeeId}`, `${adminId}_${employeeId}`]);
    assert.deepEqual(adminResponse.body.messages, messages);
    assert.equal(employeeResponse.body.adminId, adminId);
  });
});

test("Employees cannot read another employee's private conversation", async () => {
  let messageQueryCalled = false;

  await withModelStubs({
    userFindOne: (filter) => {
      if (String(filter._id) === employeeId && filter.role === "employee") {
        return makeQuery({ _id: employeeId });
      }
      return makeQuery(null);
    },
    userFindById: () => makeQuery({ role: "employee" }),
    messageFind: makeMessageQuery([], () => {
      messageQueryCalled = true;
    })
  }, async () => {
    const response = makeResponse();
    await getPrivateMessages(
      { params: { otherUserId: otherEmployeeId }, userId: employeeId, userRole: "employee" },
      response
    );

    assert.equal(response.statusCode, 403);
    assert.equal(messageQueryCalled, false);
  });
});

test("Private history rejects malformed participant IDs", async () => {
  const response = makeResponse();
  await getPrivateMessages(
    { params: { otherUserId: "not-an-object-id" }, userId: adminId, userRole: "admin" },
    response
  );

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.success, false);
});

test("Group history includes legacy group messages and filters out private messages", async () => {
  let historyFilter;
  const messages = [{ _id: "group-message" }];

  await withModelStubs({
    messageFind: makeMessageQuery(messages, (query) => {
      historyFilter = query;
    })
  }, async () => {
    const response = makeResponse();
    await getChatHistory({}, response);

    assert.deepEqual(historyFilter, {
      $or: [
        { chatType: "group" },
        { chatType: { $exists: false } }
      ]
    });
    assert.deepEqual(response.body.messages, messages);
  });
});

test("Group and private messages allow attachment-only content but still require content", async () => {
  const attachment = {
    filename: "report.pdf",
    originalName: "report.pdf",
    mimetype: "application/pdf",
    size: 100,
    path: "/uploads/report.pdf"
  };

  const groupMessage = new Message({
    sender: employeeId,
    attachments: [attachment],
    chatType: "group"
  });
  const privateMessage = new Message({
    sender: adminId,
    receiver: employeeId,
    attachments: [attachment],
    chatType: "private",
    conversationId: `${adminId}_${employeeId}`
  });
  const emptyMessage = new Message({
    sender: employeeId,
    chatType: "group",
    message: "",
    attachments: []
  });

  assert.equal(groupMessage.message, "");
  await groupMessage.validate();
  await privateMessage.validate();
  await assert.rejects(emptyMessage.validate(), (error) => {
    assert.match(error.errors.message.message, /required/);
    return true;
  });
});

test("Legacy JWTs without a role resolve the role from the authenticated user record", async () => {
  const originalSecret = process.env.JWT_SECRET;
  const originalFindById = User.findById;
  process.env.JWT_SECRET = "test-jwt-secret";
  User.findById = (id) => {
    assert.equal(id, adminId);
    return makeQuery({ role: "admin" });
  };

  const response = makeResponse();
  const request = {
    headers: {
      authorization: `Bearer ${jwt.sign({ id: adminId }, process.env.JWT_SECRET)}`
    }
  };
  let nextCalled = false;

  try {
    await authMiddleware(
      request,
      response,
      () => {
        nextCalled = true;
      }
    );
  } finally {
    User.findById = originalFindById;
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  }

  assert.equal(nextCalled, true);
  assert.equal(request.userId, adminId);
  assert.equal(request.userRole, "admin");
  assert.equal(response.statusCode, 200);
});
