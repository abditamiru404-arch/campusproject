import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";

process.env.NODE_ENV = "test";
process.env.DB_DIALECT = "sqlite";
process.env.DB_STORAGE = ":memory:";
process.env.JWT_SECRET = randomBytes(32).toString("hex");

const { sequelize } = await import("../src/config/db.js");
const {
  Role,
  User,
  College,
  Department,
  Course,
  Faculty,
  Admin,
  Class,
  Student,
  Notification,
  FeatureFlag,
} = await import("../src/model/index.js");
const app = (await import("../app.js")).default;

const tokenFor = (user, role, courseId, profile = {}) =>
  jwt.sign(
    { uid: user.user_id, role, course_id: courseId, ...profile },
    process.env.JWT_SECRET,
    { expiresIn: "1h" },
  );

test("notification HTTP dispatch keeps inbox routing and record scope intact", async (t) => {
  for (const name of [
    "Role",
    "User",
    "College",
    "Department",
    "Course",
    "Faculty",
    "Admin",
    "Class",
    "Student",
    "Notification",
    "FeatureFlag",
  ]) {
    await (await import("../src/model/index.js"))[name].sync({ force: true });
  }

  await Role.bulkCreate([
    { role_id: "ROLE-F", role_name: "Faculty" },
    { role_id: "ROLE-S", role_name: "Student" },
  ]);
  await College.create({
    college_id: "COL1",
    college_code: "C1",
    college_name: "Notification Test College",
  });
  await Department.create({
    department_id: "DEP1",
    department_code: "NT",
    college_id: "COL1",
    department_name: "Notification Test Department",
  });
  await Course.bulkCreate([
    {
      course_id: "CRS1",
      department_id: "DEP1",
      course_name: "Notification Course One",
      duration: "4",
    },
    {
      course_id: "CRS2",
      department_id: "DEP1",
      course_name: "Notification Course Two",
      duration: "4",
    },
  ]);

  const facultyUser = await User.create({
    username: "faculty-sender",
    password: randomBytes(32).toString("base64url"),
    role_id: "ROLE-F",
    status: "active",
  });
  await Faculty.create({
    faculty_id: "FAC1",
    user_id: facultyUser.user_id,
    course_id: "CRS1",
    name: "Faculty Sender",
    phone: "+251911000002",
    email: "faculty-sender@example.edu",
  });
  const classRecord = await Class.create({
    class_id: "CLASS1",
    mentor_id: "FAC1",
    course_id: "CRS1",
    year: 1,
    section: "A",
    academic_year: "2026-2027",
    semester: 1,
  });

  const makeStudent = async (username, studentId, courseId, withClass = false) => {
    const user = await User.create({
      username,
      password: randomBytes(32).toString("base64url"),
      role_id: "ROLE-S",
      status: "active",
    });
    await Student.create({
      student_id: studentId,
      user_id: user.user_id,
      department_id: "DEP1",
      course_id: courseId,
      class_pk: withClass ? classRecord.id : null,
      name: username,
      dob: "2004-01-15",
      gender: "Other",
      email: `${username}@example.edu`,
      admission_year: 2026,
      year_of_study: "FY",
    });
    return user;
  };

  const student = await makeStudent("student-one", "STU1", "CRS1", true);
  await makeStudent("student-two", "STU2", "CRS1");
  await makeStudent("student-three", "STU3", "CRS2");
  const ghostUser = await User.create({
    username: "student-without-profile",
    password: randomBytes(32).toString("base64url"),
    role_id: "ROLE-S",
    status: "active",
  });

  await FeatureFlag.create({
    feature_key: "send_notifications",
    is_active: true,
    description: "Notification HTTP regression",
  });
  await Notification.bulkCreate([
    {
      title: "Other student private update",
      message: "Not for student one",
      sender_id: facultyUser.username,
      sender_role: "Faculty",
      receiver_id: "STU2",
      receiver_role: "Student",
      course_id: "CRS1",
      target_type: "INDIVIDUAL",
    },
    {
      title: "Other course update",
      message: "Not for this course",
      sender_id: facultyUser.username,
      sender_role: "Faculty",
      receiver_id: "STU1",
      receiver_role: "Student",
      course_id: "CRS2",
      target_type: "INDIVIDUAL",
    },
  ]);

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await sequelize.close();
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const request = async (path, { method = "GET", token, body } = {}) => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(token ? { cookie: `token=${token}` } : {}),
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: await response.json() };
  };

  const facultyToken = tokenFor(facultyUser, "Faculty", "CRS1", { faculty_id: "FAC1" });
  const studentToken = tokenFor(student, "Student", "CRS1", { student_id: "STU1" });
  const ghostToken = tokenFor(ghostUser, "Student", "CRS1", { student_id: "STU1" });

  const sent = await request("/api/notifications/send", {
    method: "POST",
    token: facultyToken,
    body: {
      title: "Individual update",
      message: "Read the latest update",
      target_type: "INDIVIDUAL",
      receivers: [{ receiver_id: "STU1", receiver_role: "student" }],
    },
  });
  assert.equal(sent.status, 201);

  const classSent = await request("/api/notifications/send", {
    method: "POST",
    token: facultyToken,
    body: {
      title: "Class update",
      message: "Class announcement",
      target_type: "CLASS",
      class_id: classRecord.class_id,
    },
  });
  assert.equal(classSent.status, 201);

  const rejectedCrossCourse = await request("/api/notifications/send", {
    method: "POST",
    token: facultyToken,
    body: {
      title: "Cross-course attempt",
      message: "Must not be delivered",
      target_type: "INDIVIDUAL",
      receivers: [{ receiver_id: "STU3", receiver_role: "Student" }],
    },
  });
  assert.equal(rejectedCrossCourse.status, 404);

  const studentSend = await request("/api/notifications/send", {
    method: "POST",
    token: studentToken,
    body: {
      title: "Forbidden",
      message: "Students cannot send",
      target_type: "COURSE",
    },
  });
  assert.equal(studentSend.status, 403);

  const inbox = await request("/api/notifications/my", { token: studentToken });
  assert.equal(inbox.status, 200);
  const titles = inbox.body.notifications.map((notification) => notification.title);
  assert.ok(titles.includes("Individual update"));
  assert.ok(titles.includes("Class update"));
  assert.ok(!titles.includes("Other student private update"));
  assert.ok(!titles.includes("Other course update"));
  assert.ok(!titles.includes("Cross-course attempt"));

  // A stale token claim must not substitute for a missing database profile.
  const ghostInbox = await request("/api/notifications/my", { token: ghostToken });
  assert.equal(ghostInbox.status, 200);
  assert.ok(
    !ghostInbox.body.notifications.some((notification) => notification.title === "Individual update"),
  );

  assert.equal(await Notification.count({ where: { title: "Cross-course attempt" } }), 0);
});
