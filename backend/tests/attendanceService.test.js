import assert from "node:assert/strict";
import test from "node:test";
import Attendance from "../models/Attendance.js";
import { createPunchIn, createPunchOut } from "../services/attendanceService.js";

const employeeId = "64a000000000000000000001";
const location = { latitude: 43, longitude: -79, accuracy: 10 };

const withAttendanceStubs = async (stubs, run) => {
  const originals = {
    findOne: Attendance.findOne,
    find: Attendance.find,
    create: Attendance.create
  };

  if (stubs.findOne) Attendance.findOne = stubs.findOne;
  if (stubs.find) Attendance.find = stubs.find;
  if (stubs.create) Attendance.create = stubs.create;

  try {
    await run();
  } finally {
    Attendance.findOne = originals.findOne;
    Attendance.find = originals.find;
    Attendance.create = originals.create;
  }
};

const makeAttendanceQuery = (records) => ({
  limit() {
    return Promise.resolve(records);
  }
});

test("Attendance model indexes one active session per employee", () => {
  const activeSessionIndex = Attendance.schema.indexes().find(([keys, options]) =>
    keys.employee === 1 &&
    options.unique === true &&
    options.partialFilterExpression?.activeSession === true
  );

  assert.ok(activeSessionIndex);
});

test("Punch-in refuses to create another record while an attendance session is open", async () => {
  let created = false;
  let query;

  await withAttendanceStubs({
    findOne: async (filter) => {
      query = filter;
      return { punchIn: { time: new Date() } };
    },
    create: async () => {
      created = true;
    }
  }, async () => {
    await assert.rejects(
      createPunchIn(employeeId, location),
      (error) => error.statusCode === 400 && /already punched in/i.test(error.message)
    );
  });

  assert.deepEqual(query, { employee: employeeId, "punchOut.time": null });
  assert.equal(created, false);
});

test("Punch-in creates an attendance session when no session is active", async () => {
  const createdAttendance = { punchIn: { time: new Date() } };
  let query;
  let document;

  await withAttendanceStubs({
    findOne: async (filter) => {
      query = filter;
      return null;
    },
    create: async (value) => {
      document = value;
      return createdAttendance;
    }
  }, async () => {
    const result = await createPunchIn(employeeId, location);
    assert.equal(result, createdAttendance);
  });

  assert.deepEqual(query, { employee: employeeId, "punchOut.time": null });
  assert.equal(document.employee, employeeId);
  assert.equal(document.activeSession, true);
  assert.ok(document.punchIn.time instanceof Date);
  assert.deepEqual(document.punchIn.location, location);
});

test("Punch-in translates the active-session unique-index conflict", async () => {
  await withAttendanceStubs({
    findOne: async () => null,
    create: async () => {
      const error = new Error("duplicate active attendance");
      error.code = 11000;
      error.keyPattern = { employee: 1 };
      throw error;
    }
  }, async () => {
    await assert.rejects(
      createPunchIn(employeeId, location),
      (error) => error.statusCode === 409 && /already punched in/i.test(error.message)
    );
  });
});

test("Punch-out refuses to proceed when no active attendance session exists", async () => {
  await withAttendanceStubs({
    find: () => makeAttendanceQuery([])
  }, async () => {
    await assert.rejects(
      createPunchOut(employeeId, location),
      (error) => error.statusCode === 400 && /not punched in/i.test(error.message)
    );
  });
});

test("Punch-out refuses to choose between multiple legacy active sessions", async () => {
  let saved = false;
  const activeRecords = [
    { punchIn: { time: new Date() }, async save() { saved = true; } },
    { punchIn: { time: new Date() }, async save() { saved = true; } }
  ];

  await withAttendanceStubs({
    find: () => makeAttendanceQuery(activeRecords)
  }, async () => {
    await assert.rejects(
      createPunchOut(employeeId, location),
      (error) => error.statusCode === 409 && /multiple active attendance sessions/i.test(error.message)
    );
  });

  assert.equal(saved, false);
});

test("Punch-out calculates hours from actual punch-in and punch-out timestamps", async () => {
  const attendance = {
    punchIn: { time: new Date(Date.now() - 2.75 * 60 * 60 * 1000) },
    async save() {
      this.saved = true;
    }
  };

  await withAttendanceStubs({
    find: () => makeAttendanceQuery([attendance])
  }, async () => {
    await createPunchOut(employeeId, location);
  });

  const actualHours =
    (attendance.punchOut.time.getTime() - attendance.punchIn.time.getTime()) /
    (60 * 60 * 1000);
  assert.equal(attendance.totalWorkingHours, Number(actualHours.toFixed(2)));
  assert.equal(attendance.totalWorkingHours, 2.75);
  assert.equal(attendance.status, "Completed");
  assert.equal(attendance.activeSession, false);
  assert.equal(attendance.saved, true);
});

test("Punch-out preserves actual long session durations without an arbitrary cap", async () => {
  const attendance = {
    punchIn: { time: new Date(Date.now() - 56 * 60 * 60 * 1000) },
    async save() {}
  };

  await withAttendanceStubs({
    find: () => makeAttendanceQuery([attendance])
  }, async () => {
    await createPunchOut(employeeId, location);
  });

  assert.equal(attendance.totalWorkingHours, 56);
});

test("Punch-out rejects an invalid stored punch-in timestamp", async () => {
  let saved = false;
  const attendance = {
    punchIn: { time: "not-a-date" },
    async save() {
      saved = true;
    }
  };

  await withAttendanceStubs({
    find: () => makeAttendanceQuery([attendance])
  }, async () => {
    await assert.rejects(
      createPunchOut(employeeId, location),
      (error) => error.statusCode === 400 && /invalid attendance time/i.test(error.message)
    );
  });

  assert.equal(saved, false);
});
