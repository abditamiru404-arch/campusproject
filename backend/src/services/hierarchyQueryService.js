import {
  AcademicYear,
  AcademicTerm,
  College,
  Department,
  Course,
  ClassSection,
  Teacher,
  User,
} from "../models/index.js";

/**
 * Fetches paginated hierarchical sections (AcademicYear -> AcademicTerm -> College -> Department -> Course -> Section)
 * using explicit joins and projections to avoid N+1 queries.
 */
export const getAcademicHierarchy = async ({
  collegeId = null,
  departmentId = null,
  teacherId = null,
  academicYearId = null,
  termId = null,
  page = 1,
  limit = 20,
} = {}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const offset = (safePage - 1) * safeLimit;

  const sectionWhere = {};
  if (termId) sectionWhere.term_id = termId;
  if (teacherId) sectionWhere.teacher_id = teacherId;

  const termWhere = {};
  if (academicYearId) termWhere.academic_year_id = academicYearId;

  const courseWhere = {};
  if (departmentId) courseWhere.department_id = departmentId;

  const deptWhere = {};
  if (collegeId) deptWhere.college_id = collegeId;

  const { count, rows } = await ClassSection.findAndCountAll({
    where: sectionWhere,
    attributes: [
      "section_id",
      "section_code",
      "capacity",
      "enrolled_count",
      "schedule_days",
      "start_time",
      "end_time",
      "room_location",
    ],
    include: [
      {
        model: AcademicTerm,
        attributes: ["term_id", "term_name", "term_number", "is_active", "status", "registration_open"],
        where: Object.keys(termWhere).length ? termWhere : undefined,
        required: true,
        include: [
          {
            model: AcademicYear,
            attributes: ["academic_year_id", "year_label", "is_current"],
            required: true,
          },
        ],
      },
      {
        model: Course,
        attributes: ["course_id", "course_code", "course_title", "credit_hours", "prerequisite_course_id"],
        where: Object.keys(courseWhere).length ? courseWhere : undefined,
        required: true,
        include: [
          {
            model: Department,
            attributes: ["department_id", "department_code", "department_name"],
            where: Object.keys(deptWhere).length ? deptWhere : undefined,
            required: true,
            include: [
              {
                model: College,
                attributes: ["college_id", "college_code", "college_name"],
                required: true,
              },
            ],
          },
        ],
      },
      {
        model: Teacher,
        attributes: ["teacher_id", "staff_code", "academic_rank"],
        required: false,
        include: [
          {
            model: User,
            attributes: ["full_name", "email"],
            required: false,
          },
        ],
      },
    ],
    order: [["section_id", "ASC"]],
    limit: safeLimit,
    offset,
  });

  return {
    data: rows,
    pagination: {
      total: count,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(count / safeLimit),
    },
  };
};
