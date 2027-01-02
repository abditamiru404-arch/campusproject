import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomInt } from "node:crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

// Model methods are mocked below; no database records are needed in this file.
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || randomBytes(32).toString("hex");

const { sequelize } = await import("../src/config/db.js");
const {
  Student,
  CourseSection,
  SubjectComponent,
  Subject,
  StudentMarks,
  SubjectResult,
  Department,
  Enrollment,
  Attendance,
  Faculty,
  Timetable,
  Course,
  User,
  LearningMaterial,
  FeePayment,
} = await import("../src/model/index.js");
const { enrollInSection } = await import("../src/controllers/enrollmentController.js");
const { getStudentCGPA, calculateWeightedGpa } = await import("../src/controllers/resultController.js");
const { login } = await import("../src/controllers/authControllers.js");
const { SESSION_COOKIE_MAX_AGE_MS } = await import("../src/config/session.js");
const { updateMarks } = await import("../src/controllers/marksController.js");
const {
  getRegistrarAcademicRecords,
  getRegistrarEnrollments,
  createRegistrarEnrollment,
} = await import("../src/controllers/registrarController.js");
const { createCostSharingAgreement } = await import("../src/controllers/costSharingController.js");
const { deleteAttendance, updateAttendance } = await import("../src/controllers/attendanceController.js");
const { verifyOTPAndResetPassword } = await import("../src/controllers/passwordResetController.js");
const { issueToken } = await import("../src/services/resetTokenStore.js");
const { requireStudentSelf, isFacultyUser } = await import("../src/middleware/scopeMiddleware.js");
const { evaluateRetakeGpaPolicy } = await import("../src/policies/lifecyclePolicy.js");
const { getMaterials, downloadMaterial } = await import("../src/controllers/learningMaterialController.js");
const { getFeeReceipt } = await import("../src/controllers/printFeeController.js");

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
  cookie(name, value, options) {
    this.cookieCall = { name, value, options };
    return this;
  },
  clearCookie(name, options) {
    this.clearedCookie = { name, options };
    return this;
  },
});

const mockTransaction = () => ({
  LOCK: { UPDATE: "UPDATE" },
  commit: async () => {},
  rollback: async () => {},
});

test("enrollment uses the validated section_id instead of an undeclared variable", async (t) => {
  t.mock.method(sequelize, "transaction", async () => mockTransaction());
  t.mock.method(Student, "findOne", async () => ({ student_id: "S1", user_id: 7 }));
  let receivedSectionId;
  t.mock.method(CourseSection, "findByPk", async (id) => {
    receivedSectionId = id;
    return null;
  });

  const res = mockRes();
  await enrollInSection(
    { user: { uid: 7, role: "Student" }, body: { section_id: 42 } },
    res
  );

  assert.equal(receivedSectionId, 42);
  assert.equal(res.statusCode, 404);
  assert.equal(res.body.code, "SECTION_NOT_FOUND");
});

test("CGPA resolves the student profile from the login user id", async (t) => {
  t.mock.method(Student, "findOne", async () => ({ student_id: "S1", name: "Student One" }));
  t.mock.method((await import("../src/model/index.js")).SemesterResult, "findAll", async () => []);
  t.mock.method(SubjectResult, "findAll", async () => []);

  const res = mockRes();
  await getStudentCGPA(
    { user: { uid: 7, role: "Student" }, params: {}, query: {} },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.student_id, "S1");
});

test("mark update reaches its normal not-found response without an undeclared component-type variable", async (t) => {
  t.mock.method(sequelize, "transaction", async () => mockTransaction());
  t.mock.method(SubjectComponent, "findByPk", async () => ({
    component_id: 3,
    subject_id: "SUB1",
    type: "ASSIGNMENT",
    max_marks: 100,
  }));
  t.mock.method(Student, "findOne", async () => ({ student_id: "S1", course_id: "C1" }));
  t.mock.method(Subject, "findOne", async () => ({ subject_id: "SUB1", course_id: "C1" }));
  t.mock.method(StudentMarks, "findOne", async () => null);

  const res = mockRes();
  await updateMarks(
    {
      user: { uid: 8, role: "Faculty", course_id: "C1" },
      body: {
        student_id: "S1",
        subject_id: "SUB1",
        component_id: 3,
        marks_obtained: 50,
      },
    },
    res
  );

  assert.equal(res.statusCode, 404);
  assert.match(res.body.message, /Use enterMarks/);
});

test("academic records never fall back to an unscoped query for a restricted registrar", async (t) => {
  t.mock.method(Department, "findAll", async () => []);
  let studentWhere;
  t.mock.method(Student, "findAll", async (options) => {
    studentWhere = options.where;
    return [];
  });

  const res = mockRes();
  await getRegistrarAcademicRecords(
    { user: { role: "college_registrar", college_id: "C1" }, query: {} },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.deepEqual(studentWhere, { department_id: ["__NONE__"] });
});

test("enrollment filters intersect a requested student with registrar scope", async (t) => {
  t.mock.method(Department, "findAll", async () => [{ department_id: "D1" }]);
  t.mock.method(Student, "findAll", async () => [{ student_id: "S1" }]);
  let enrollmentWhere;
  t.mock.method(Enrollment, "findAll", async (options) => {
    enrollmentWhere = options.where;
    return [];
  });

  const res = mockRes();
  await getRegistrarEnrollments(
    {
      user: { role: "college_registrar", college_id: "C1" },
      query: { student_id: "S2" },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.deepEqual(enrollmentWhere.student_id, ["__NONE__"]);
});

test("college registrar cannot create an agreement for another college", async (t) => {
  t.mock.method(Student, "findOne", async () => ({ student_id: "S2", department_id: "D2" }));
  t.mock.method(Department, "findOne", async () => ({ college_id: "C2" }));

  const res = mockRes();
  await createCostSharingAgreement(
    {
      user: { uid: 9, role: "Registrar", scope_type: "COLLEGE", college_id: "C1" },
      query: {},
      body: { student_id: "S2" },
    },
    res
  );

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, "FORBIDDEN_COLLEGE_SCOPE");
});

test("seeded college registrar alias is recognized as a cost-sharing manager", async (t) => {
  t.mock.method(Student, "findOne", async () => null);

  const res = mockRes();
  await createCostSharingAgreement(
    {
      user: { uid: 10, role: "college_registrar", college_id: "C1" },
      query: {},
      body: { student_id: "S1" },
    },
    res
  );

  // A missing student proves the request passed the role gate and reached the
  // student-scope lookup instead of being rejected as an unknown role.
  assert.equal(res.statusCode, 404);
  assert.equal(res.body.code, "STUDENT_NOT_FOUND");
});

test("faculty cannot delete another instructor's attendance record", async (t) => {
  let destroyed = false;
  t.mock.method(Attendance, "findByPk", async () => ({
    id: 1,
    class_id: "CLASS1",
    subject_id: "SUB1",
    destroy: async () => {
      destroyed = true;
    },
  }));
  t.mock.method(Faculty, "findOne", async () => ({ faculty_id: "FAC1", user_id: 8 }));
  t.mock.method(Timetable, "findOne", async () => null);

  const res = mockRes();
  await deleteAttendance(
    { user: { uid: 8, role: "Faculty" }, params: { id: 1 } },
    res
  );

  assert.equal(res.statusCode, 403);
  assert.equal(destroyed, false);
});

test("login sets an HttpOnly cookie without returning the JWT in JSON", async (t) => {
  const loginUsername = "student";
  const storedHash = randomBytes(32).toString("base64url");
  const loginPassword = randomBytes(32).toString("base64url");
  t.mock.method(User, "findOne", async () => ({
    user_id: 7,
    username: loginUsername,
    password: storedHash,
    status: "active",
    Role: { role_name: "Student" },
  }));
  t.mock.method(bcrypt, "compare", async () => true);
  t.mock.method(Student, "findOne", async () => ({
    student_id: "S1",
    course_id: "C1",
    department_id: "D1",
    name: "Student One",
  }));
  t.mock.method(Department, "findOne", async () => ({
    department_id: "D1",
    college_id: "COL1",
    College: { college_name: "College One" },
  }));

  const res = mockRes();
  await login({ body: { username: loginUsername, password: loginPassword } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.token, undefined);
  assert.equal(res.cookieCall.name, "token");
  assert.equal(res.cookieCall.options.httpOnly, true);
  assert.equal(res.cookieCall.options.maxAge, SESSION_COOKIE_MAX_AGE_MS);
  assert.ok(res.cookieCall.value);
  const session = jwt.verify(res.cookieCall.value, process.env.JWT_SECRET);
  assert.equal(session.student_id, "S1");
  assert.equal(session.exp - session.iat, Math.floor(SESSION_COOKIE_MAX_AGE_MS / 1000));
  assert.equal(res.body.student_id, "S1");
});

test("weighted GPA uses grade points and attempted credits", () => {
  assert.equal(calculateWeightedGpa(17, 2), 8.5);
  assert.equal(calculateWeightedGpa(10, 4), 2.5);
  assert.equal(calculateWeightedGpa(10, 0), 0);
});

test("retake CGPA handles numeric pass flags and mixed subject id types", () => {
  const result = evaluateRetakeGpaPolicy([
    { subject_id: 10, exam_id: 1, credits: 4, grade_point: 0, is_pass: 0 },
    { subject_id: "10", exam_id: 2, credits: 4, grade_point: 9, is_pass: 1 },
  ]);

  assert.equal(result.countedCourses, 1);
  assert.equal(result.attemptedCredits, 4);
  assert.equal(result.earnedCredits, 4);
  assert.equal(result.cumulativeGpa, 9);

  const failed = evaluateRetakeGpaPolicy([
    { subject_id: "FAIL1", exam_id: 1, credits: 3, grade_point: 9, is_pass: 0 },
  ]);
  assert.equal(failed.earnedCredits, 0);
  assert.equal(failed.cumulativeGpa, 0);
});

test("department-head flags cannot turn a non-faculty role into faculty", () => {
  assert.equal(isFacultyUser({ role: "Student", is_department_head: true }), false);
  assert.equal(isFacultyUser({ role: "Faculty", is_department_head: true }), true);
  assert.equal(isFacultyUser({ role: "DepartmentHead" }), true);
});

test("student self scope resolves legacy tokens before checking the requested student", async (t) => {
  t.mock.method(Student, "findOne", async () => ({ student_id: "S1" }));
  const req = {
    user: { uid: 7, role: "student" },
    params: { studentId: "S1" },
    query: {},
  };
  const res = mockRes();
  let nextCalled = false;
  await requireStudentSelf(req, res, () => { nextCalled = true; });

  assert.equal(nextCalled, true);
  assert.equal(req.user.student_id, "S1");

  const forbiddenRes = mockRes();
  await requireStudentSelf(
    { user: { uid: 7, role: "Student", student_id: "S1" }, params: { studentId: "S2" }, query: {} },
    forbiddenRes,
    () => { throw new Error("cross-student request must not continue"); }
  );
  assert.equal(forbiddenRes.statusCode, 403);
  assert.equal(forbiddenRes.body.code, "FORBIDDEN_STUDENT_SCOPE");
});

test("learning materials cannot be listed or downloaded without an authorized course scope", async (t) => {
  let queried = false;
  t.mock.method(LearningMaterial, "findAll", async () => {
    queried = true;
    return [];
  });
  const listRes = mockRes();
  await getMaterials(
    { user: { uid: 1, role: "FinanceOfficer", course_id: "C1" }, query: {} },
    listRes
  );
  assert.equal(listRes.statusCode, 403);
  assert.equal(queried, false);

  t.mock.method(LearningMaterial, "findByPk", async () => ({
    course_id: "C1",
    file_path: "uploads/learning-materials/test.pdf",
    title: "test",
    file_type: "pdf",
  }));
  const downloadRes = mockRes();
  downloadRes.download = () => { throw new Error("download must be blocked"); };
  await downloadMaterial(
    { user: { uid: 1, role: "FinanceOfficer" }, params: { id: 1 } },
    downloadRes
  );
  assert.equal(downloadRes.statusCode, 403);
});

test("faculty cannot read another student's fee receipt through the receipt endpoint", async (t) => {
  t.mock.method(FeePayment, "findByPk", async () => ({
    id: 1,
    student_id: "S2",
    fee_structure_id: 1,
    payment_date: "2026-01-01",
    amount_paid: 100,
  }));
  t.mock.method(Student, "findOne", async () => ({
    student_id: "S2",
    course_id: "C1",
    user_id: 8,
  }));

  const res = mockRes();
  await getFeeReceipt(
    { user: { uid: 9, role: "Faculty", course_id: "C1" }, params: { payment_id: 1 } },
    res
  );
  assert.equal(res.statusCode, 403);
  assert.match(res.body.message, /own receipts/);
});

test("college registrar cannot read a receipt outside the assigned college", async (t) => {
  t.mock.method(FeePayment, "findByPk", async () => ({
    id: 2,
    student_id: "S2",
    fee_structure_id: 1,
    payment_date: "2026-01-01",
    amount_paid: 100,
  }));
  t.mock.method(Student, "findOne", async () => ({
    student_id: "S2",
    course_id: "C1",
    department_id: "D2",
    user_id: 8,
  }));
  t.mock.method(Department, "findOne", async () => ({ college_id: "COL2" }));

  const res = mockRes();
  await getFeeReceipt(
    {
      user: { uid: 10, role: "college_registrar", college_id: "COL1", course_id: "C1" },
      params: { payment_id: 2 },
    },
    res
  );
  assert.equal(res.statusCode, 403);
});

test("Admin attendance update resolves an instructor without a faculty profile", async (t) => {
  t.mock.method(Student, "findAll", async () => [{ student_id: "S1", name: "Student One" }]);
  t.mock.method(Attendance, "findAll", async () => [{ faculty_id: "FAC-ADMIN" }]);
  let created;
  t.mock.method(Attendance, "bulkCreate", async (records) => {
    created = records;
    return records;
  });

  const res = mockRes();
  await updateAttendance(
    {
      user: { uid: 1, role: "Admin" },
      body: {
        class_id: "CLASS1",
        subject_id: "SUB1",
        lecture_no: 1,
        date: "2026-12-31",
        students: [{ student_id: "S1", status: "Present" }],
      },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(created[0].faculty_id, "FAC-ADMIN");
});

test("college registrar cannot enroll a student into another college section", async (t) => {
  t.mock.method(sequelize, "transaction", async () => mockTransaction());
  t.mock.method(Student, "findOne", async () => ({ student_id: "S1", department_id: "D1" }));
  t.mock.method(Department, "findOne", async ({ where }) => ({
    college_id: where.department_id === "D1" ? "C1" : "C2",
  }));
  t.mock.method(Course, "findOne", async () => ({ department_id: "D2" }));
  t.mock.method(CourseSection, "findByPk", async () => ({
    section_id: 9,
    subject_id: "SUB2",
    Subject: { course_id: "COURSE2" },
    Semester: { is_active: true },
    enrolled_count: 0,
    capacity: 50,
  }));

  const res = mockRes();
  await createRegistrarEnrollment(
    {
      user: { uid: 10, role: "college_registrar", college_id: "C1" },
      body: { student_id: "S1", section_id: 9 },
    },
    res
  );

  assert.equal(res.statusCode, 403);
  assert.match(res.body.message, /section is outside/);
});

test("password reset accepts the HttpOnly cookie and clears it after success", async (t) => {
  const resetUsername = "student";
  const otp = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const newPassword = `Test${randomBytes(24).toString("hex")}!a`;
  const previousHash = randomBytes(32).toString("base64url");
  const otpHash = await bcrypt.hash(otp, 4);
  const token = jwt.sign(
    { uid: 7, username: resetUsername, otpHash },
    process.env.JWT_SECRET,
    { expiresIn: "10m" }
  );
  issueToken(token, otpHash);
  let saved = false;
  const user = {
    username: resetUsername,
    password: previousHash,
    save: async () => {
      saved = true;
    },
  };
  t.mock.method(User, "findOne", async () => user);

  const res = mockRes();
  await verifyOTPAndResetPassword(
    {
      body: { otp, newPassword },
      cookies: { password_reset_token: token },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(saved, true);
  assert.notEqual(user.password, previousHash);
  assert.equal(res.clearedCookie.name, "password_reset_token");
  assert.equal(res.clearedCookie.options.path, "/reset-password");
});
