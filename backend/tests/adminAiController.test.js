import assert from "node:assert/strict";
import test from "node:test";
import { buildToolResponseMessage } from "../controllers/adminAiController.js";

test("Admin tool responses summarize results without repeating records", () => {
  const employees = [{ name: "Alex" }, { name: "Jordan" }];
  const attendance = [{ employee: { name: "Alex" } }];

  assert.equal(
    buildToolResponseMessage("get_all_employees", {
      totalEmployees: employees.length,
      employees
    }),
    "Employees found: 2."
  );
  assert.equal(
    buildToolResponseMessage("get_absent_employees", {
      totalAbsent: employees.length,
      employees
    }),
    "Absent employees found: 2."
  );
  assert.equal(
    buildToolResponseMessage("get_all_attendance", {
      totalRecords: attendance.length,
      attendance
    }),
    "Attendance records found: 1."
  );
  assert.equal(
    buildToolResponseMessage("add_employee", {
      employee: { name: "Taylor", email: "taylor@example.com" }
    }),
    "Employee created successfully."
  );
});

test("Admin tool response rejects unknown actions", () => {
  assert.throws(
    () => buildToolResponseMessage("unknown_action", {}),
    /Unknown tool: unknown_action/
  );
});
