import test, { after } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.DB_DIALECT = "sqlite";
process.env.DB_STORAGE = ":memory:";
process.env.JWT_SECRET = process.env.JWT_SECRET || "report-regression-secret";

const { sequelize } = await import("../src/config/db.js");
const { Class } = await import("../src/model/Class.js");
const { getOverallClassAttendancereport } = await import("../src/controllers/studentReportController.js");
const reportRoutes = (await import("../src/routes/studentReportRoutes.js")).default;

after(async () => {
  await sequelize.close();
});

const mockRes = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

test("class report routes reject students before returning directories or reports", () => {
  for (const path of [
    "/student/date-wise-report",
    "/student/class-wise-report",
    "/student/classes-for-datewise-report",
    "/student/subjects-and-students-for-datewise-report",
    "/student/overall-class-wise",
  ]) {
    const layer = reportRoutes.stack.find((entry) => entry.route?.path === path);
    assert.ok(layer, `missing report route ${path}`);
    const manager = layer.route.stack[1]?.handle;
    assert.equal(typeof manager, "function");
    const res = mockRes();
    let nextCalled = false;
    manager({ user: { role: "Student" } }, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false, path);
    assert.equal(res.statusCode, 403, path);
  }
});

test("overall class report rejects a faculty member outside the class course", async (t) => {
  t.mock.method(Class, "findOne", async () => ({
    id: 12,
    course_id: "COURSE-2",
    Faculty: { user_id: 8 },
  }));

  const res = mockRes();
  await getOverallClassAttendancereport(
    {
      user: { uid: 8, role: "Faculty", course_id: "COURSE-1" },
      query: { class_id: "12" },
    },
    res,
  );

  assert.equal(res.statusCode, 403);
  assert.match(res.body.message, /outside your course scope/);
});
