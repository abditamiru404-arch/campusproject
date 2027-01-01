import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { authMiddleware, adminMiddleware, adminOrFacultyMiddleware } from "../src/middleware/authMiddleware.js";
import { validateBody } from "../src/middleware/validate.js";
import {
  requireRoles,
  resolveCollegeScope,
  requireCollegeScope,
  resolveDepartmentScope,
  requireDepartmentHeadScope,
  assertSectionInstructor,
  assertActiveTermForWrite,
} from "../src/middleware/scopeMiddleware.js";

const createMockRes = () => {
  const res = {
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
  };
  return res;
};

test("authMiddleware rejects missing token with 401", () => {
  const req = { cookies: {}, headers: {} };
  const res = createMockRes();
  let nextCalled = false;

  authMiddleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
});

test("authMiddleware verifies valid JWT and attaches req.user", () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";
  const token = jwt.sign({ uid: 1, role: "Admin", course_id: "ECEG" }, process.env.JWT_SECRET);
  const req = { cookies: { token }, headers: {} };
  const res = createMockRes();
  let nextCalled = false;

  authMiddleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(req.user.role, "Admin");
  assert.equal(req.user.course_id, "ECEG");
});

test("authMiddleware does not accept a bearer token as a session", () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";
  const token = jwt.sign({ uid: 1, role: "Admin" }, process.env.JWT_SECRET);
  const req = { cookies: {}, headers: { authorization: `Bearer ${token}` } };
  const res = createMockRes();
  let nextCalled = false;

  authMiddleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.code, "NOT_SIGNED_IN");
});

test("adminMiddleware blocks non-Admin roles with 403", () => {
  const req = { user: { role: "Student" } };
  const res = createMockRes();
  let nextCalled = false;

  adminMiddleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
});

test("adminOrFacultyMiddleware allows Faculty and blocks Student", () => {
  const facultyReq = { user: { role: "Faculty" } };
  const facultyRes = createMockRes();
  let facultyNext = false;
  adminOrFacultyMiddleware(facultyReq, facultyRes, () => {
    facultyNext = true;
  });
  assert.equal(facultyNext, true);

  const studentReq = { user: { role: "Student" } };
  const studentRes = createMockRes();
  let studentNext = false;
  adminOrFacultyMiddleware(studentReq, studentRes, () => {
    studentNext = true;
  });
  assert.equal(studentNext, false);
  assert.equal(studentRes.statusCode, 403);
});

test("validateBody returns 400 VALIDATION_ERROR on invalid payload and passes valid payload", () => {
  const schema = z.object({
    section_id: z.coerce.number().int().positive(),
  });
  const middleware = validateBody(schema);

  const badReq = { body: { section_id: -5 } };
  const badRes = createMockRes();
  let badNext = false;
  middleware(badReq, badRes, () => {
    badNext = true;
  });
  assert.equal(badNext, false);
  assert.equal(badRes.statusCode, 400);
  assert.equal(badRes.body.code, "VALIDATION_ERROR");

  const goodReq = { body: { section_id: "12" } };
  const goodRes = createMockRes();
  let goodNext = false;
  middleware(goodReq, goodRes, () => {
    goodNext = true;
  });
  assert.equal(goodNext, true);
  assert.equal(goodReq.body.section_id, 12);
});

test("requireRoles allows Admin/Registrar and blocks Student with 403", () => {
  const guard = requireRoles("Admin", "Registrar");
  const regReq = { user: { role: "Registrar" } };
  const regRes = createMockRes();
  let regNext = false;
  guard(regReq, regRes, () => {
    regNext = true;
  });
  assert.equal(regNext, true);

  const stuReq = { user: { role: "Student" } };
  const stuRes = createMockRes();
  let stuNext = false;
  guard(stuReq, stuRes, () => {
    stuNext = true;
  });
  assert.equal(stuNext, false);
  assert.equal(stuRes.statusCode, 403);
});

test("resolveCollegeScope enforces College Registrar boundary and allows Central Registrar", () => {
  const central = { role: "Registrar", scope_type: "CENTRAL", college_id: null };
  assert.equal(resolveCollegeScope(central, "CCI"), "CCI");
  assert.equal(resolveCollegeScope(central, null), null);

  const centralAlias = { role: "central_registrar", college_id: null };
  assert.equal(resolveCollegeScope(centralAlias, "HIT"), "HIT");

  const hitReg = { role: "Registrar", scope_type: "COLLEGE", college_id: "HIT" };
  assert.equal(resolveCollegeScope(hitReg, null), "HIT");
  assert.equal(resolveCollegeScope(hitReg, "HIT"), "HIT");
  assert.throws(() => resolveCollegeScope(hitReg, "CCI"), { statusCode: 403 });

  const collegeAlias = { role: "college_registrar", college_id: "HIT" };
  assert.throws(() => resolveCollegeScope(collegeAlias, "CCI"), { statusCode: 403 });
});

test("requireCollegeScope middleware attaches resolvedCollegeId and returns 403 on cross-college request", () => {
  const okReq = { user: { role: "college_registrar", college_id: "HIT" }, query: {} };
  const okRes = createMockRes();
  let okNext = false;
  requireCollegeScope(okReq, okRes, () => {
    okNext = true;
  });
  assert.equal(okNext, true);
  assert.equal(okReq.resolvedCollegeId, "HIT");

  const badReq = { user: { role: "college_registrar", college_id: "HIT" }, query: { college_id: "CCI" } };
  const badRes = createMockRes();
  let badNext = false;
  requireCollegeScope(badReq, badRes, () => {
    badNext = true;
  });
  assert.equal(badNext, false);
  assert.equal(badRes.statusCode, 403);
  assert.equal(badRes.body.code, "FORBIDDEN_COLLEGE_SCOPE");
});

test("resolveDepartmentScope and requireDepartmentHeadScope enforce department_id isolation", () => {
  const deptHead = { role: "department_head", department_id: "ECEG" };
  assert.equal(resolveDepartmentScope(deptHead, null), "ECEG");
  assert.equal(resolveDepartmentScope(deptHead, "ECEG"), "ECEG");
  assert.throws(() => resolveDepartmentScope(deptHead, "CS"), { statusCode: 403 });

  const reqBad = { user: { role: "Faculty", is_department_head: true, head_department_id: "ECEG" }, query: { department_id: "SE" } };
  const resBad = createMockRes();
  let nextBad = false;
  requireDepartmentHeadScope(reqBad, resBad, () => {
    nextBad = true;
  });
  assert.equal(nextBad, false);
  assert.equal(resBad.statusCode, 403);
  assert.equal(resBad.body.code, "FORBIDDEN_DEPARTMENT_SCOPE");
});

test("assertSectionInstructor blocks unassigned faculty with 403", () => {
  const section = { section_id: 10, faculty_id: "FAC_HIT_001" };
  assert.doesNotThrow(() => assertSectionInstructor("FAC_HIT_001", section));
  assert.throws(() => assertSectionInstructor("FAC_HIT_002", section), { statusCode: 403 });
});

test("assertActiveTermForWrite allows GET on closed semester but blocks POST/PATCH/DELETE with 403 TERM_READ_ONLY", () => {
  assert.doesNotThrow(() => assertActiveTermForWrite("GET", false));
  assert.doesNotThrow(() => assertActiveTermForWrite("POST", true));
  assert.throws(() => assertActiveTermForWrite("POST", false), { statusCode: 403, code: "TERM_READ_ONLY" });
  assert.throws(() => assertActiveTermForWrite("PATCH", false), { statusCode: 403, code: "TERM_READ_ONLY" });
  assert.throws(() => assertActiveTermForWrite("DELETE", false), { statusCode: 403, code: "TERM_READ_ONLY" });
});
