import test, { after } from "node:test";
import assert from "node:assert/strict";
import { sequelize, AcademicYear, AcademicTerm, Course, ClassSection } from "../src/models/index.js";

after(async () => {
  await sequelize.close();
});

test("Phase 1 AcademicYear rejects end_date < start_date", async () => {
  const ay = AcademicYear.build({
    year_label: "2027-2028",
    start_date: "2027-09-15",
    end_date: "2027-06-01",
  });
  await assert.rejects(() => ay.validate(), /end_date must be >= start_date/);
});

test("Phase 1 AcademicTerm rejects end_date < start_date", async () => {
  const term = AcademicTerm.build({
    academic_year_id: 1,
    term_name: "Semester I",
    term_number: 1,
    start_date: "2027-09-15",
    end_date: "2027-08-01",
  });
  await assert.rejects(() => term.validate(), /end_date must be >= start_date/);
});

test("Phase 1 Course rejects self-prerequisite", async () => {
  const course = Course.build({
    course_id: 42,
    department_id: 1,
    course_code: "ECEG-9999",
    course_title: "Self Prereq Test",
    credit_hours: 3,
    prerequisite_course_id: 42,
  });
  await assert.rejects(() => course.validate(), /cannot be its own prerequisite/);
});

test("Phase 1 ClassSection enforces 0 <= enrolled_count <= capacity", async () => {
  const overbooked = ClassSection.build({
    course_id: 1,
    term_id: 1,
    section_code: "Sec Z",
    capacity: 30,
    enrolled_count: 31,
  });
  await assert.rejects(() => overbooked.validate(), /0 <= enrolled_count <= capacity/);

  const valid = ClassSection.build({
    course_id: 1,
    term_id: 1,
    section_code: "Sec A",
    capacity: 30,
    enrolled_count: 30,
  });
  await assert.doesNotReject(() => valid.validate());
});
