import test, { after } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.DB_DIALECT = "sqlite";
process.env.DB_STORAGE = ":memory:";
process.env.JWT_SECRET = process.env.JWT_SECRET || "notification-regression-secret";

const { sequelize } = await import("../src/config/db.js");
const { Student } = await import("../src/model/Student.js");
const { User } = await import("../src/model/User.js");
const { Notification } = await import("../src/model/Notification.js");
const {
  fetchAllUsersForNotification,
  getUserNotifications,
  sendNotification,
} = await import("../src/controllers/notificationController.js");
const notificationRoutes = (await import("../src/routes/notificationRoutes.js")).default;
const semesterRoutes = (await import("../src/routes/semesterRoutes.js")).default;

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

const findRoute = (router, path, method) => {
  const layer = router.stack.find(
    (entry) => entry.route?.path === path && entry.route.methods[method],
  );
  assert.ok(layer, `missing ${method.toUpperCase()} ${path}`);
  return layer.route;
};

const assertManagerRejectsStudent = (route) => {
  const manager = route.stack[1]?.handle;
  assert.equal(typeof manager, "function");
  const res = mockRes();
  let nextCalled = false;
  manager({ user: { role: "Student" } }, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
};

test("notification management routes reject students before their controllers", () => {
  for (const [path, method] of [
    ["/send", "post"],
    ["/users-for-notification", "get"],
    ["/classes", "get"],
    ["/my-notifications", "get"],
    ["/:id", "put"],
    ["/:id", "delete"],
    ["/:id", "get"],
  ]) {
    assertManagerRejectsStudent(findRoute(notificationRoutes, path, method));
  }
});

test("notification inbox does not require the management role or get captured by /:id", () => {
  const route = findRoute(notificationRoutes, "/my", "get");
  assert.equal(route.stack.length, 2);
  const inboxIndex = notificationRoutes.stack.findIndex(
    (entry) => entry.route === route,
  );
  const idIndex = notificationRoutes.stack.findIndex(
    (entry) => entry.route?.path === "/:id" && entry.route.methods.get,
  );
  assert.ok(inboxIndex >= 0 && inboxIndex < idIndex);
});

test("semester activation and closure reject students before their controllers", () => {
  assertManagerRejectsStudent(findRoute(semesterRoutes, "/:id/activate", "patch"));
  assertManagerRejectsStudent(findRoute(semesterRoutes, "/:id/close", "patch"));
});

test("student inbox matching uses the student profile id and canonical role", async (t) => {
  t.mock.method(Student, "findOne", async () => ({
    student_id: "STU-001",
    Class: { class_id: "CLASS-001" },
  }));
  let queryOptions;
  t.mock.method(sequelize, "query", async (_sql, options) => {
    queryOptions = options;
    return [];
  });

  const res = mockRes();
  await getUserNotifications(
    { user: { uid: 7, role: "student", course_id: "COURSE-1" } },
    res,
  );

  assert.equal(res.statusCode, 200);
  assert.deepEqual(queryOptions.replacements, {
    course_id: "COURSE-1",
    role: "Student",
    receiver_id: "STU-001",
    class_id: "CLASS-001",
  });
});

test("notification role aliases are persisted as canonical model values", async (t) => {
  t.mock.method(User, "findOne", async () => ({ username: "faculty-user" }));
  let created;
  t.mock.method(Notification, "create", async (value) => {
    created = value;
    return value;
  });

  const res = mockRes();
  await sendNotification(
    {
      user: { uid: 8, role: "instructor", course_id: "COURSE-1" },
      body: {
        title: "Class update",
        message: "Please review the latest material.",
        target_type: "ROLE",
        receiver_role: "student",
      },
    },
    res,
  );

  assert.equal(res.statusCode, 201);
  assert.equal(created.sender_role, "Faculty");
  assert.equal(created.receiver_role, "Student");
});

test("notification recipient directory is restricted to the sender course", async (t) => {
  let sql;
  t.mock.method(sequelize, "query", async (query) => {
    sql = query;
    return [];
  });

  const res = mockRes();
  await fetchAllUsersForNotification(
    { user: { uid: 8, role: "Faculty", course_id: "COURSE-1" } },
    res,
  );

  assert.equal(res.statusCode, 200);
  assert.match(sql, /FROM admins\s+WHERE course_id = :course_id/);
});
