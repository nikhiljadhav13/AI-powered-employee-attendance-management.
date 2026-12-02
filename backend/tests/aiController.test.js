import assert from "node:assert/strict";
import test from "node:test";
import { formatAttendanceHistoryMessage } from "../controllers/aiController.js";

test("Attendance history renders one readable India-time Markdown table", () => {
  const message = formatAttendanceHistoryMessage([
    {
      punchInTime: "2026-12-02T04:59:18.476Z",
      punchOutTime: "2026-12-02T05:04:18.476Z",
      totalWorkingHours: 0.08,
      status: "Completed"
    },
    {
      punchInTime: "2026-12-01T12:25:00.000Z",
      punchOutTime: "2026-12-01T12:26:00.000Z",
      totalWorkingHours: 0.01,
      status: "Completed"
    }
  ]);

  assert.match(message, /^## My Attendance History/m);
  assert.match(message, /\| Dec 2, 2026, 10:29 AM \| Dec 2, 2026, 10:34 AM \| 0\.08 hrs \| Completed \|/);
  assert.match(message, /\| Dec 1, 2026, 5:55 PM \| Dec 1, 2026, 5:56 PM \| 0\.01 hrs \| Completed \|/);
  assert.match(message, /\*\*Total Records:\*\* 2/);
  assert.equal((message.match(/^\| --- \| --- \| --- \| --- \|$/gm) || []).length, 1);
  assert.doesNotMatch(message, /2026-12-\d\dT/);
});

test("Empty attendance history returns a clear message and zero count", () => {
  assert.equal(
    formatAttendanceHistoryMessage([]),
    "## My Attendance History\n\nNo attendance records were found.\n\n**Total Records:** 0"
  );
});
