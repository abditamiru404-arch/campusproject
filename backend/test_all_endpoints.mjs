import app from './app.js';
import { sequelize } from './src/config/db.js';
import fs from 'fs';
import path from 'path';

process.env.NODE_ENV = 'test';

const PORT = 5098;
const BASE_URL = `http://localhost:${PORT}`;

let server;
let adminCookie = '';
let facultyCookie = '';
let studentCookie = '';

// Test state holders
let testContext = {};

const results = [];

async function loginUser(username, password) {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  const data = await res.json();
  const rawCookie = res.headers.get('set-cookie');
  const cookie = rawCookie ? rawCookie.split(';')[0] : '';
  return { status: res.status, cookie, data };
}

async function runTest(name, config) {
  const start = Date.now();
  let status = 0;
  let ok = false;
  let errorMsg = '';
  let responseBody = null;

  try {
    const url = typeof config.url === 'function' ? config.url(testContext) : config.url;
    const method = config.method || 'GET';
    const headers = {};

    let cookie = '';
    if (config.role === 'admin') cookie = adminCookie;
    else if (config.role === 'faculty') cookie = facultyCookie;
    else if (config.role === 'student') cookie = studentCookie;
    else if (config.cookie) cookie = config.cookie;

    if (cookie) headers['Cookie'] = cookie;

    let body = undefined;
    if (config.formData) {
      body = typeof config.formData === 'function' ? config.formData(testContext) : config.formData;
    } else if (config.body) {
      headers['Content-Type'] = 'application/json';
      const rawBody = typeof config.body === 'function' ? config.body(testContext) : config.body;
      body = JSON.stringify(rawBody);
    }

    const res = await fetch(`${BASE_URL}${url}`, {
      method,
      headers,
      body
    });

    status = res.status;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      responseBody = await res.json();
    } else {
      responseBody = await res.text();
    }

    const allowed = config.expected || [200, 201, 204];
    ok = allowed.includes(status);
    if (!ok) {
      errorMsg = typeof responseBody === 'object' ? JSON.stringify(responseBody) : String(responseBody).slice(0, 150);
    }
  } catch (err) {
    status = 500;
    ok = false;
    errorMsg = err.message;
  }

  const duration = Date.now() - start;
  const result = {
    id: results.length + 1,
    name,
    method: config.method || 'GET',
    endpoint: typeof config.url === 'function' ? config.url(testContext) : config.url,
    role: config.role || 'none',
    status,
    ok,
    duration,
    errorMsg,
    responseBody
  };

  results.push(result);
  const statusSym = ok ? '✓' : '✗';
  console.log(`${statusSym} [${result.id.toString().padStart(3)}] ${result.method.padEnd(6)} ${result.endpoint.padEnd(50)} [${result.role.padEnd(7)}] -> ${result.status} (${duration}ms)${ok ? '' : ' ERR: ' + errorMsg.slice(0, 80)}`);
  return result;
}

async function setup() {
  server = app.listen(PORT);
  console.log(`Test server running at ${BASE_URL}`);

  // Ensure test users are active and feature flags enabled
  await sequelize.query("UPDATE users SET status = 'active' WHERE username IN ('ADMINBCA001', 'BCAFAC001', '23BCA001')");
  await sequelize.query("UPDATE featureflags SET is_active = 1 WHERE feature_key = 'send_notifications'");

  // 1. Authenticate Personas
  const adminLogin = await loginUser('ADMINBCA001', 'Password@123');
  adminCookie = adminLogin.cookie;
  console.log(`Admin login status: ${adminLogin.status}`);

  const facultyLogin = await loginUser('BCAFAC001', 'Password@123');
  facultyCookie = facultyLogin.cookie;
  console.log(`Faculty login status: ${facultyLogin.status}`);

  const studentLogin = await loginUser('23BCA001', 'Password@123');
  studentCookie = studentLogin.cookie;
  console.log(`Student login status: ${studentLogin.status}`);

  // 2. Fetch context IDs from DB
  const [classes] = await sequelize.query("SELECT id, class_id, course_id, academic_year, semester FROM classes WHERE course_id = 'BCA001' LIMIT 5");
  const [subjects] = await sequelize.query("SELECT id, subject_id, course_id, semester FROM subjects WHERE course_id = 'BCA001' LIMIT 5");
  const [faculties] = await sequelize.query("SELECT id, faculty_id, user_id, course_id FROM faculties WHERE course_id = 'BCA001' LIMIT 5");
  const [students] = await sequelize.query("SELECT id, student_id, user_id, course_id, class_pk FROM students WHERE course_id = 'BCA001' LIMIT 5");
  const [exams] = await sequelize.query("SELECT exam_id, course_id, semester, academic_year FROM exams WHERE course_id = 'BCA001' LIMIT 5");
  const [components] = await sequelize.query("SELECT component_id, subject_id FROM subjectcomponents LIMIT 5");
  const [timetables] = await sequelize.query("SELECT id, class_pk, subject_id, faculty_id, day_of_week FROM timetables LIMIT 5");
  const [notifications] = await sequelize.query("SELECT id FROM notifications LIMIT 5");
  const [fees] = await sequelize.query("SELECT id, course_id, academic_year, semester FROM feestructures WHERE course_id = 'BCA001' LIMIT 5");
  const [payments] = await sequelize.query("SELECT id FROM feepayments LIMIT 5");
  const [events] = await sequelize.query("SELECT event_id, title FROM events LIMIT 5");
  const [attendances] = await sequelize.query("SELECT id, class_id, subject_id, lecture_no, date FROM attendances LIMIT 5");
  const [sessionPlans] = await sequelize.query("SELECT id, plan_id, subject_id, faculty_id FROM sessionplannings LIMIT 5");
  const [feedbacks] = await sequelize.query("SELECT id, student_id, faculty_id FROM feedbacks LIMIT 5");
  const [backlogs] = await sequelize.query("SELECT backlog_id, student_id, subject_id FROM backlogs LIMIT 5");
  const [examTimetables] = await sequelize.query("SELECT id, exam_id, subject_id FROM examtimetables LIMIT 5");
  const [materials] = await sequelize.query("SELECT id, faculty_id, subject_id FROM learningmaterials LIMIT 5");

  testContext = {
    classes,
    subjects,
    faculties,
    students,
    exams,
    components,
    timetables,
    notifications,
    fees,
    payments,
    events,
    attendances,
    sessionPlans,
    feedbacks,
    backlogs,
    examTimetables,
    materials,
    class: classes[0] || {},
    subject: subjects[0] || {},
    faculty: faculties[0] || {},
    student: students[0] || {},
    exam: exams[0] || {},
    component: components[0] || {},
    timetable: timetables[0] || {},
    notification: notifications[0] || {},
    fee: fees[0] || {},
    payment: payments[0] || {},
    event: events[0] || {},
    attendance: attendances[0] || {},
    sessionPlan: sessionPlans[0] || {},
    feedback: feedbacks[0] || {},
    backlog: backlogs[0] || {},
    examTimetable: examTimetables[0] || {},
    material: materials[0] || {}
  };

  console.log('Test context initialized with live DB records.');
}

async function runAllTests() {
  await setup();

  console.log('\n--- 1. ROOT & AUTH ENDPOINTS ---');
  await runTest('Root Health Check', { url: '/', method: 'GET', expected: [200] });
  await runTest('Auth Verify (Admin)', { url: '/api/auth/verify', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Auth Verify (Faculty)', { url: '/api/auth/verify', method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Auth Verify (Student)', { url: '/api/auth/verify', method: 'GET', role: 'student', expected: [200] });
  await runTest('Auth Login', {
    url: '/api/auth/login',
    method: 'POST',
    body: { username: 'ADMINBCA001', password: 'Password@123' },
    expected: [200]
  });
  await runTest('Auth Logout', { url: '/api/auth/logout', method: 'POST', role: 'student', expected: [200] });
  await runTest('Auth Register (Validation test)', {
    url: '/api/auth/register',
    method: 'POST',
    body: { username: 'NEW_TEST_USER_999', password: 'Password@123', role: 'Student' },
    expected: [201, 400]
  });

  console.log('\n--- 2. DASHBOARD ENDPOINTS ---');
  await runTest('Dashboard (Admin)', { url: '/api/dashboard', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Dashboard (Faculty)', { url: '/api/dashboard', method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Dashboard (Student)', { url: '/api/dashboard', method: 'GET', role: 'student', expected: [200] });

  console.log('\n--- 3. PROFILE ENDPOINTS ---');
  await runTest('Get Profile Picture', { url: '/api/profile/get', method: 'GET', role: 'student', expected: [200, 404] });
  await runTest('Admin Info', { url: '/api/profile/adminInfo', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Update My Profile', {
    url: '/api/profile/update-my-profile',
    method: 'PUT',
    role: 'student',
    body: { phone: '9876543210' },
    expected: [200, 400]
  });
  await runTest('Change Password', {
    url: '/api/profile/change-password',
    method: 'PUT',
    role: 'student',
    body: { oldPassword: 'WrongPassword', newPassword: 'NewPassword@123' },
    expected: [400, 401] // Tested validation branch safely
  });
  await runTest('Upload Profile Picture', {
    url: '/api/profile/upload',
    method: 'POST',
    role: 'student',
    formData: () => {
      const fd = new FormData();
      fd.append('photo', new Blob(['test dummy content'], { type: 'image/png' }), 'avatar.png');
      return fd;
    },
    expected: [200, 201]
  });
  await runTest('Delete Profile Picture', { url: '/api/profile/delete', method: 'DELETE', role: 'student', expected: [200] });

  console.log('\n--- 4. CLASSES ENDPOINTS ---');
  await runTest('Get All Classes', { url: '/api/classes', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Current Year Classes', { url: '/api/classes/current-year', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Class By ID', { url: ctx => `/api/classes/${ctx.class.id || 98}`, method: 'GET', role: 'admin', expected: [200] });
  let createdClassId = null;
  const createClassRes = await runTest('Create Class', {
    url: '/api/classes',
    method: 'POST',
    role: 'admin',
    body: {
      year: 'FY',
      semester: 1,
      sections: ['Z'],
      academic_year: '2025-26',
      mentor_id: 'BCAFAC001'
    },
    expected: [201, 200]
  });
  if (createClassRes.responseBody?.data?.[0]?.id) createdClassId = createClassRes.responseBody.data[0].id;
  await runTest('Update Class', {
    url: ctx => `/api/classes/${createdClassId || ctx.class.id || 98}`,
    method: 'PUT',
    role: 'admin',
    body: { section: 'Y' },
    expected: [200]
  });
  if (createdClassId) {
    await runTest('Delete Class', {
      url: `/api/classes/${createdClassId}`,
      method: 'DELETE',
      role: 'admin',
      expected: [200]
    });
  }

  console.log('\n--- 5. SUBJECTS ENDPOINTS ---');
  await runTest('Get All Subjects', { url: '/api/subjects', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Subject By ID', { url: ctx => `/api/subjects/${ctx.subject.subject_id || 'SUBBCA001'}`, method: 'GET', role: 'admin', expected: [200] });
  const testSubCode = `SUBTST${Date.now().toString().slice(-4)}`;
  const createSubRes = await runTest('Create Subject', {
    url: '/api/subjects',
    method: 'POST',
    role: 'admin',
    body: {
      subject_id: testSubCode,
      subject_name: 'Automated Test Subject',
      credit: 3,
      semester: 1,
      lecture_per_week: 3
    },
    expected: [201, 200]
  });
  let createdSubCode = testSubCode;
  if (createSubRes.responseBody?.subject?.subject_id) {
    createdSubCode = createSubRes.responseBody.subject.subject_id;
  }
  await runTest('Update Subject', {
    url: `/api/subjects/${createdSubCode}`,
    method: 'PUT',
    role: 'admin',
    body: { subject_name: 'Automated Test Subject Updated', credit: 4, lecture_per_week: 4 },
    expected: [200]
  });
  await runTest('Delete Subject', {
    url: `/api/subjects/${createdSubCode}`,
    method: 'DELETE',
    role: 'admin',
    expected: [200]
  });

  console.log('\n--- 6. FACULTIES ENDPOINTS ---');
  await runTest('Get All Faculties', { url: '/api/faculties', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Faculty By ID', { url: ctx => `/api/faculties/${ctx.faculty.id || 1}`, method: 'GET', role: 'admin', expected: [200] });
  const testFacNum = Date.now().toString().slice(-4);
  const testFacUser = `FAC_TST_${testFacNum}`;
  let createdFacId = null;
  let createdFacUserId = null;
  const createFacRes = await runTest('Create Faculty', {
    url: '/api/faculties',
    method: 'POST',
    role: 'admin',
    body: {
      name: 'Test Automation Faculty',
      email: `testfac${testFacNum}@example.com`,
      phone: `9876${testFacNum.padStart(6, '0')}`,
      department_id: 'DEPT001',
      username: testFacUser,
      password: 'Password@123'
    },
    expected: [201, 200, 400]
  });
  if (createFacRes.responseBody?.faculty?.id) {
    createdFacId = createFacRes.responseBody.faculty.id;
    createdFacUserId = createFacRes.responseBody.faculty.user_id;
  }
  await runTest('Update Faculty', {
    url: ctx => `/api/faculties/${createdFacId || ctx.faculty.id || 1}`,
    method: 'PUT',
    role: 'admin',
    body: { name: 'Test Automation Faculty Updated' },
    expected: [200]
  });
  await runTest('Active/Inactive Faculty', {
    url: ctx => `/api/faculties/active-inactive/${createdFacUserId || ctx.faculty.user_id || 801}`,
    method: 'PUT',
    role: 'admin',
    expected: [200]
  });
  await sequelize.query("UPDATE users SET status = 'active' WHERE username IN ('ADMINBCA001', 'BCAFAC001', '23BCA001')");
  if (createdFacId) {
    await runTest('Delete Faculty', {
      url: `/api/faculties/${createdFacId}`,
      method: 'DELETE',
      role: 'admin',
      expected: [200]
    });
  }

  console.log('\n--- 7. STUDENTS ENDPOINTS ---');
  await runTest('Get All Students', { url: '/api/students', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Student By ID', { url: ctx => `/api/students/${ctx.student.id || 1}`, method: 'GET', role: 'admin', expected: [200] });
  const testStuNum = Date.now().toString().slice(-4);
  const testStuUser = `STU_TST_${testStuNum}`;
  let createdStuId = null;
  let createdStuUserId = null;
  const createStuRes = await runTest('Create Student', {
    url: '/api/students',
    method: 'POST',
    role: 'admin',
    body: {
      name: 'Test Automation Student',
      email: `teststu${testStuNum}@example.com`,
      dob: '2004-05-15',
      gender: 'Male',
      class_pk: 98,
      admission_year: 2025,
      year_of_study: 'FY',
      department_id: 'DEPT001',
      username: testStuUser,
      password: 'Password@123'
    },
    expected: [201, 200, 400]
  });
  if (createStuRes.responseBody?.student?.id) {
    createdStuId = createStuRes.responseBody.student.id;
    createdStuUserId = createStuRes.responseBody.student.user_id;
  }
  await runTest('Update Student', {
    url: ctx => `/api/students/${createdStuId || ctx.student.id || 1}`,
    method: 'PUT',
    role: 'admin',
    body: { name: 'Test Automation Student Updated' },
    expected: [200]
  });
  await runTest('Active/Inactive Student', {
    url: ctx => `/api/students/active-inactive/${createdStuUserId || ctx.student.user_id || 301}`,
    method: 'PUT',
    role: 'admin',
    expected: [200]
  });
  await sequelize.query("UPDATE users SET status = 'active' WHERE username IN ('ADMINBCA001', 'BCAFAC001', '23BCA001')");
  if (createdStuId) {
    await runTest('Delete Student', {
      url: `/api/students/${createdStuId}`,
      method: 'DELETE',
      role: 'admin',
      expected: [200]
    });
  }

  console.log('\n--- 8. TIMETABLES ENDPOINTS ---');
  await runTest('Get All Timetables', { url: '/api/timetables', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Timetable Current Year Classes', { url: '/api/timetables/current-year-classes', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Timetable Subjects', { url: '/api/timetables/subjects', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Timetable Faculties', { url: '/api/timetables/faculties', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Timetable by Class ID', { url: ctx => `/api/timetables/class/${ctx.class.class_id || 'FY_BCA_A'}`, method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Available Slots', { url: ctx => `/api/timetables/available-slots/${ctx.class.id || 98}/Monday`, method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get My Timetable (Faculty)', { url: '/api/timetables/my-timetable', method: 'GET', role: 'faculty', expected: [200] });
  let createdTtId = null;
  const createTtRes = await runTest('Create Timetable Entry', {
    url: '/api/timetables',
    method: 'POST',
    role: 'admin',
    body: ctx => ({
      class_id: ctx.class.id || 98,
      subject_id: ctx.subject.subject_id || 'SUBBCA001',
      faculty_id: ctx.faculty.faculty_id || 'BCAFAC001',
      day_of_week: 'Sunday',
      start_time: '17:00:00',
      end_time: '18:00:00',
      room_no: 'R101'
    }),
    expected: [201, 200, 400]
  });
  if (createTtRes.responseBody?.data?.id) createdTtId = createTtRes.responseBody.data.id;
  await runTest('Update Timetable Entry', {
    url: ctx => `/api/timetables/${createdTtId || ctx.timetable.id || 1}`,
    method: 'PUT',
    role: 'admin',
    body: { start_time: '17:00:00', end_time: '17:50:00' },
    expected: [200]
  });
  if (createdTtId) {
    await runTest('Delete Timetable Entry', {
      url: `/api/timetables/${createdTtId}`,
      method: 'DELETE',
      role: 'admin',
      expected: [200]
    });
  }

  console.log('\n--- 9. COMPONENTS ENDPOINTS ---');
  await runTest('Get Component Subjects', { url: '/api/components/subjects', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Components by Subject', { url: ctx => `/api/components/${ctx.subject.subject_id || 'SUBBCA001'}`, method: 'GET', role: 'admin', expected: [200] });
  let createdCompId = null;
  const createCompRes = await runTest('Create Component', {
    url: '/api/components',
    method: 'POST',
    role: 'admin',
    body: ctx => ({
      subject_id: ctx.subject.subject_id || 'SUBBCA001',
      type: 'ASSIGNMENT',
      max_marks: 25,
      min_marks: 10
    }),
    expected: [201, 200, 400]
  });
  if (createCompRes.responseBody?.data?.component_id) createdCompId = createCompRes.responseBody.data.component_id;
  await runTest('Update Component', {
    url: ctx => `/api/components/${createdCompId || ctx.component.component_id || 1}`,
    method: 'PUT',
    role: 'admin',
    body: { max_marks: 30 },
    expected: [200]
  });
  if (createdCompId) {
    await runTest('Delete Component', {
      url: `/api/components/${createdCompId}`,
      method: 'DELETE',
      role: 'admin',
      expected: [200]
    });
  }

  console.log('\n--- 10. EXAMS ENDPOINTS ---');
  await runTest('Get All Exams', { url: '/api/exams', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Current Year Exams', { url: '/api/exams/current-year-exam', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Exam By ID', { url: ctx => `/api/exams/${ctx.exam.exam_id || 6}`, method: 'GET', role: 'admin', expected: [200] });
  let createdExamId = null;
  const createExamRes = await runTest('Create Exam', {
    url: '/api/exams',
    method: 'POST',
    role: 'admin',
    body: {
      name: `Automated Test Exam ${Date.now().toString().slice(-4)}`,
      exam_type: 'REGULAR',
      semester: 1,
      academic_year: '2025-26'
    },
    expected: [201, 200]
  });
  if (createExamRes.responseBody?.data?.exam_id) createdExamId = createExamRes.responseBody.data.exam_id;
  await runTest('Update Exam', {
    url: ctx => `/api/exams/${createdExamId || ctx.exam.exam_id || 6}`,
    method: 'PUT',
    role: 'admin',
    body: { name: 'Automated Test Exam Updated' },
    expected: [200]
  });

  console.log('\n--- 11. EXAM TIMETABLE ENDPOINTS ---');
  await runTest('Get Exam Timetable by Exam ID', { url: ctx => `/api/exam-timetable/${createdExamId || ctx.exam.exam_id || 6}`, method: 'GET', role: 'admin', expected: [200] });
  let createdEtId = null;
  const createEtRes = await runTest('Create Exam Timetable Entry', {
    url: '/api/exam-timetable',
    method: 'POST',
    role: 'admin',
    body: ctx => ({
      exam_id: createdExamId || ctx.exam.exam_id || 6,
      subject_id: ctx.subject.subject_id || 'SUBBCA001',
      exam_date: '2026-12-15',
      start_time: '10:00:00',
      end_time: '13:00:00',
      room_no: 'LH-1'
    }),
    expected: [201, 200, 400]
  });
  if (createEtRes.responseBody?.data?.id) createdEtId = createEtRes.responseBody.data.id;
  await runTest('Update Exam Timetable Entry', {
    url: ctx => `/api/exam-timetable/${createdEtId || ctx.examTimetable.id || 1}`,
    method: 'PUT',
    role: 'admin',
    body: { room_no: 'LH-2' },
    expected: [200]
  });
  if (createdEtId) {
    await runTest('Delete Exam Timetable Entry', {
      url: `/api/exam-timetable/${createdEtId}`,
      method: 'DELETE',
      role: 'admin',
      expected: [200]
    });
  }

  await runTest('Publish Exam', {
    url: ctx => `/api/exams/${createdExamId || ctx.exam.exam_id || 6}/publish`,
    method: 'PATCH',
    role: 'admin',
    expected: [200, 400]
  });
  if (createdExamId) {
    await runTest('Delete Exam', {
      url: `/api/exams/${createdExamId}`,
      method: 'DELETE',
      role: 'admin',
      expected: [200]
    });
  }

  console.log('\n--- 12. MARKS ENDPOINTS ---');
  await runTest('Get Marks Subjects by Semester', { url: '/api/marks/subjects/1', method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Get Marks Components by Subject', { url: ctx => `/api/marks/components/${ctx.subject.subject_id || 'SUBBCA001'}`, method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Get Marks Exams', { url: '/api/marks/exams?semester=1&academic_year=2023-24', method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Get Students by Exam', { url: ctx => `/api/marks/students-by-exam/${ctx.exam.exam_id || 6}`, method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Enter Marks', {
    url: '/api/marks/enter-marks',
    method: 'POST',
    role: 'admin',
    body: ctx => ({
      student_id: ctx.student.student_id || '23BCA001',
      subject_id: 'SUBBCA001',
      component_id: 24,
      marks_obtained: 12
    }),
    expected: [200, 201]
  });
  await runTest('Bulk Enter Marks', {
    url: '/api/marks/bulk-enter-marks',
    method: 'POST',
    role: 'admin',
    body: ctx => ({
      subject_id: 'SUBBCA001',
      component_id: 24,
      marks: [
        {
          student_id: ctx.student.student_id || '23BCA001',
          marks_obtained: 13
        }
      ]
    }),
    expected: [200, 201]
  });
  await runTest('Update Marks', {
    url: '/api/marks/update-marks',
    method: 'PUT',
    role: 'admin',
    body: ctx => ({
      student_id: ctx.student.student_id || '23BCA001',
      subject_id: 'SUBBCA001',
      component_id: 24,
      marks_obtained: 14
    }),
    expected: [200]
  });

  console.log('\n--- 13. RESULTS & STUDENT RESULTS ENDPOINTS ---');
  await runTest('Generate Single Student Result', {
    url: '/api/results',
    method: 'POST',
    role: 'admin',
    body: ctx => ({
      student_id: ctx.student.student_id || '23BCA001',
      exam_id: 6
    }),
    expected: [200, 201, 400]
  });
  await runTest('Generate Bulk Results', {
    url: '/api/results/all',
    method: 'POST',
    role: 'admin',
    body: {
      exam_id: 6,
      semester: 1
    },
    expected: [200, 201, 400, 404]
  });
  await runTest('Get My Results (Student)', { url: '/api/student-results/my-results', method: 'GET', role: 'student', expected: [200] });

  console.log('\n--- 14. BACKLOGS ENDPOINTS ---');
  await runTest('Get Active Backlogs', { url: '/api/backlogs/active', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Eligible Backlog Students', { url: ctx => `/api/backlogs/eligible/${ctx.subject.subject_id || 'SUBBCA001'}`, method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Student Backlog History', { url: ctx => `/api/backlogs/student/${ctx.student.student_id || '23BCA001'}`, method: 'GET', role: 'admin', expected: [200] });
  let createdBlExamId = null;
  const createBlRes = await runTest('Create Backlog Exam', {
    url: '/api/backlogs',
    method: 'POST',
    role: 'admin',
    body: {
      subject_id: 'SUBBCA021',
      semester: 6,
      academic_year: '2025-26'
    },
    expected: [200, 201, 400]
  });
  if (createBlRes.responseBody?.data?.exam?.exam_id) {
    createdBlExamId = createBlRes.responseBody.data.exam.exam_id;
    await sequelize.query(`UPDATE exams SET status = 'PUBLISHED' WHERE exam_id = ${createdBlExamId}`);
  }
  await runTest('Enter Backlog Marks', {
    url: '/api/backlogs/marks',
    method: 'POST',
    role: 'admin',
    body: ctx => ({
      student_id: ctx.student.student_id || '23BCA001',
      subject_id: 'SUBBCA021',
      exam_id: createdBlExamId || 6,
      type: 'BACKLOG_EXTERNAL',
      marks_obtained: 45
    }),
    expected: [200, 201, 400]
  });
  await runTest('Generate Backlog Result', {
    url: '/api/backlogs/generate-result',
    method: 'POST',
    role: 'admin',
    body: {
      exam_id: createdBlExamId || 6
    },
    expected: [200, 201, 400]
  });

  console.log('\n--- 15. ATTENDANCE ENDPOINTS ---');
  await runTest('Get Attendance Classes', { url: '/api/attendance/classes', method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Get Attendance Subjects', { url: ctx => `/api/attendance/subjects/${ctx.class.id || 98}/2026-04-06`, method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Get Attendance Students', { url: ctx => `/api/attendance/students/${ctx.class.id || 98}`, method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Get Attendance Lectures', { url: ctx => `/api/attendance/lectures/${ctx.class.id || 98}/${ctx.subject.subject_id || 'SUBBCA001'}/2026-04-06`, method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Get Student Attendance (Self)', { url: '/api/attendance/student', method: 'GET', role: 'student', expected: [200] });
  await runTest('Get Attendance Data for Update', { url: ctx => `/api/attendance/dataforupdate/${ctx.class.id || 98}/${ctx.subject.subject_id || 'SUBBCA001'}/1/2026-04-06`, method: 'GET', role: 'faculty', expected: [200, 404] });
  let createdAttId = null;
  const createAttRes = await runTest('Mark Attendance', {
    url: '/api/attendance',
    method: 'POST',
    role: 'faculty',
    body: ctx => ({
      class_id: ctx.class.id || 98,
      subject_id: 'SUBBCA005',
      lecture_no: 1,
      date: '2026-11-20',
      attendance: [
        { student_id: ctx.student.student_id || '23BCA001', status: 'Present' }
      ]
    }),
    expected: [200, 201, 409]
  });
  await runTest('Update Attendance', {
    url: '/api/attendance/update',
    method: 'PUT',
    role: 'faculty',
    body: ctx => ({
      class_id: ctx.class.id || 98,
      subject_id: 'SUBBCA005',
      lecture_no: 1,
      date: '2026-11-20',
      students: [
        { student_id: ctx.student.student_id || '23BCA001', status: 'Absent' }
      ]
    }),
    expected: [200]
  });
  await runTest('Delete Attendance by ID', {
    url: ctx => `/api/attendance/${ctx.attendance.id || 1}`,
    method: 'DELETE',
    role: 'admin',
    expected: [200]
  });

  console.log('\n--- 16. FEE & RECEIPTS ENDPOINTS ---');
  await runTest('Get Fee Students', { url: '/api/fee/students', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Check Fee Status', { url: ctx => `/api/fee/check-fee-status?student_id=${ctx.student.student_id || '23BCA001'}&academic_year=2024-25&semester=1`, method: 'GET', role: 'admin', expected: [200, 404] });
  let createdFeeId = null;
  const createFeeRes = await runTest('Create Fee Structure', {
    url: '/api/fee/fee-structure/create',
    method: 'POST',
    role: 'admin',
    body: {
      academic_year: '2025-26',
      semester: 6,
      tuition_fee: 50000,
      exam_fee: 2000,
      library_fee: 1000
    },
    expected: [200, 201, 400]
  });
  if (createFeeRes.responseBody?.data?.id) createdFeeId = createFeeRes.responseBody.data.id;
  await runTest('Update Fee Structure', {
    url: ctx => `/api/fee/fee-structure/update/${createdFeeId || ctx.fee.id || 1}`,
    method: 'PUT',
    role: 'admin',
    body: { tuition_fee: 52000 },
    expected: [200]
  });
  await runTest('Assign Fee to Student', {
    url: '/api/fee/student-fee/assign',
    method: 'POST',
    role: 'admin',
    body: ctx => ({
      student_id: ctx.student.student_id || '23BCA001',
      fee_structure_id: createdFeeId || ctx.fee.id || 1
    }),
    expected: [200, 201, 400]
  });
  await runTest('Pay Fee', {
    url: '/api/fee/pay',
    method: 'POST',
    role: 'admin',
    body: ctx => ({
      student_id: ctx.student.student_id || '23BCA001',
      fee_structure_id: createdFeeId || ctx.fee.id || 1,
      amount_paid: 1000,
      payment_mode: 'CASH',
      payment_date: '2026-11-16'
    }),
    expected: [200, 201, 400]
  });
  await runTest('Get Fee Receipts', { url: '/api/fee-receipts', method: 'GET', role: 'student', expected: [200] });
  await runTest('Get Fee Receipt by ID', { url: ctx => `/api/fee-receipts/${ctx.payment.id || 1}`, method: 'GET', role: 'student', expected: [200, 403, 404] });
  await runTest('Download Fee Receipt PDF', { url: ctx => `/api/fee-receipts/${ctx.payment.id || 1}/pdf`, method: 'GET', role: 'student', expected: [200, 403, 404] });

  console.log('\n--- 17. HALL TICKETS ENDPOINTS ---');
  await runTest('Get Exam for Hallticket', { url: '/api/hall-tickets/get-exam-for-hallticket?semester=1&academic_year=2023-24&exam_type=REGULAR', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get My Halltickets (Student)', { url: '/api/hall-tickets/my?semester=2&academic_year=2023-24&exam_type=REGULAR', method: 'GET', role: 'student', expected: [200] });
  await runTest('Generate Hall Tickets', {
    url: '/api/hall-tickets/generate',
    method: 'POST',
    role: 'admin',
    body: ctx => ({
      exam_id: 8,
      semester: 2
    }),
    expected: [200, 201, 404]
  });

  console.log('\n--- 18. SESSION PLANNING ENDPOINTS ---');
  await runTest('Get Teaching Info', { url: '/api/session/teaching-info', method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Get Faculty Subject from Timetable', { url: '/api/session/get-facultysubject', method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Get All Session Plans', { url: '/api/session/all', method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Get Session Plans by Date', { url: '/api/session/date?date=2026-04-06', method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Get Session Plan by Subject', { url: '/api/session/session-plan/SUBBCA005', method: 'GET', role: 'faculty', expected: [200] });
  let createdPlanId = null;
  const createPlanRes = await runTest('Create Session Plan', {
    url: '/api/session',
    method: 'POST',
    role: 'faculty',
    body: ctx => ({
      class_pk: ctx.class.id || 98,
      subject_id: 'SUBBCA005',
      topics: 'Introduction to Testing',
      lecture_no: 1,
      date: '2026-04-06'
    }),
    expected: [200, 201, 400]
  });
  if (createPlanRes.responseBody?.data?.plan_id) createdPlanId = createPlanRes.responseBody.data.plan_id;
  await runTest('Update Session Plan', {
    url: ctx => `/api/session/${createdPlanId || ctx.sessionPlan.plan_id || 'SP-001'}`,
    method: 'PUT',
    role: 'faculty',
    body: { topics: 'Updated Topic Name' },
    expected: [200, 404]
  });
  await runTest('Update Session Plan Status', {
    url: ctx => `/api/session/session-plan/status/${ctx.sessionPlan.id || 1}`,
    method: 'PUT',
    role: 'faculty',
    body: { status: 'Completed' },
    expected: [200, 404]
  });
  if (createdPlanId) {
    await runTest('Delete Session Plan', {
      url: `/api/session/${createdPlanId}`,
      method: 'DELETE',
      role: 'faculty',
      expected: [200]
    });
  }

  console.log('\n--- 19. LEARNING MATERIALS ENDPOINTS ---');
  await runTest('Get Learning Materials', { url: '/api/learning-materials', method: 'GET', role: 'student', expected: [200] });
  await runTest('Get Learning Materials Subject', { url: ctx => `/api/learning-materials/subject?class_id=${ctx.class.id || 98}`, method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Get Subjects from Timetable for Materials', { url: '/api/learning-materials/subjects-from-timetable', method: 'GET', role: 'student', expected: [200] });
  let createdMatId = null;
  const createMatRes = await runTest('Upload Learning Material', {
    url: '/api/learning-materials',
    method: 'POST',
    role: 'faculty',
    formData: ctx => {
      const fd = new FormData();
      fd.append('file', new Blob(['Sample lecture notes content'], { type: 'text/plain' }), 'lecture_notes.txt');
      fd.append('title', 'Unit 1 Overview');
      fd.append('description', 'Test lecture material');
      fd.append('subject_id', ctx.subject.subject_id || 'SUBBCA001');
      fd.append('class_pk', String(ctx.class.id || 98));
      return fd;
    },
    expected: [200, 201]
  });
  if (createMatRes.responseBody?.material?.id) createdMatId = createMatRes.responseBody.material.id;
  await runTest('Get Learning Material by ID', { url: ctx => `/api/learning-materials/${createdMatId || ctx.material.id || 1}`, method: 'GET', role: 'student', expected: [200, 404] });
  await runTest('Download Learning Material', { url: ctx => `/api/learning-materials/${createdMatId || ctx.material.id || 1}/download`, method: 'GET', role: 'student', expected: [200, 404] });
  if (createdMatId) {
    await runTest('Delete Learning Material', {
      url: `/api/learning-materials/${createdMatId}`,
      method: 'DELETE',
      role: 'faculty',
      expected: [200]
    });
  }

  console.log('\n--- 20. NOTIFICATIONS ENDPOINTS ---');
  await runTest('Get Notification Classes', { url: '/api/notifications/classes', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Users for Notification', { url: '/api/notifications/users-for-notification', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get My Notifications', { url: '/api/notifications/my', method: 'GET', role: 'student', expected: [200] });
  await runTest('Get Sent Notifications', { url: '/api/notifications/my-notifications', method: 'GET', role: 'admin', expected: [200] });
  let createdNotifId = null;
  const createNotifRes = await runTest('Send Notification', {
    url: '/api/notifications/send',
    method: 'POST',
    role: 'admin',
    body: {
      title: 'Automated Test Notification',
      message: 'This is a test notification message.',
      target_type: 'COURSE'
    },
    expected: [200, 201]
  });
  if (createNotifRes.responseBody?.notification?.id) createdNotifId = createNotifRes.responseBody.notification.id;
  await runTest('Get Notification by ID', { url: ctx => `/api/notifications/${createdNotifId || ctx.notification.id || 1}`, method: 'GET', role: 'admin', expected: [200, 404] });
  await runTest('Update Notification', {
    url: ctx => `/api/notifications/${createdNotifId || ctx.notification.id || 1}`,
    method: 'PUT',
    role: 'admin',
    body: { title: 'Updated Notification Title' },
    expected: [200]
  });
  if (createdNotifId) {
    await runTest('Delete Notification', {
      url: `/api/notifications/${createdNotifId}`,
      method: 'DELETE',
      role: 'admin',
      expected: [200]
    });
  }

  console.log('\n--- 21. FEEDBACK ENDPOINTS ---');
  await runTest('Get All Feedbacks', { url: '/api/feedback/all', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Accepted Feedbacks', { url: '/api/feedback/accepted', method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Get Pending Feedbacks', { url: '/api/feedback/pending', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Get Faculty Feedback (For Student)', { url: '/api/feedback/faculty-feedback', method: 'GET', role: 'student', expected: [200] });
  await runTest('Get Student My Feedback', { url: ctx => `/api/feedback/my-feedback/${ctx.student.student_id || '23BCA001'}`, method: 'GET', role: 'student', expected: [200] });
  let createdFbId = null;
  const createFbRes = await runTest('Submit Feedback', {
    url: '/api/feedback/submit',
    method: 'POST',
    role: 'student',
    body: ctx => ({
      faculty_id: ctx.faculty.faculty_id || 'BCAFAC001',
      rating: 5,
      comments: 'Great teaching methodology!'
    }),
    expected: [200, 201]
  });
  if (createFbRes.responseBody?.feedback?.id) createdFbId = createFbRes.responseBody.feedback.id;
  await runTest('Accept Feedback', {
    url: ctx => `/api/feedback/accept/${createdFbId || ctx.feedback.id || 1}`,
    method: 'PUT',
    role: 'admin',
    expected: [200]
  });
  await runTest('Reject Feedback', {
    url: ctx => `/api/feedback/reject/${createdFbId || ctx.feedback.id || 1}`,
    method: 'PUT',
    role: 'admin',
    expected: [200]
  });

  console.log('\n--- 22. EVENTS ENDPOINTS ---');
  await runTest('Get Events by Course', { url: '/api/event/course', method: 'GET', role: 'admin', expected: [200] });
  let createdEvId = null;
  const createEvRes = await runTest('Create Event', {
    url: '/api/event',
    method: 'POST',
    role: 'admin',
    body: {
      category: 'academic',
      title: 'Automated Tech Fest 2026',
      description: 'Annual college tech fest',
      event_date: '2026-12-20',
      event_time: '09:00:00',
      location: 'Main Auditorium'
    },
    expected: [200, 201]
  });
  if (createEvRes.responseBody?.event?.event_id) createdEvId = createEvRes.responseBody.event.event_id;
  await runTest('Update Event', {
    url: ctx => `/api/event/${createdEvId || ctx.event.event_id || 1}`,
    method: 'PUT',
    role: 'admin',
    body: { location: 'Seminar Hall 1' },
    expected: [200]
  });
  if (createdEvId) {
    await runTest('Delete Event', {
      url: `/api/event/${createdEvId}`,
      method: 'DELETE',
      role: 'admin',
      expected: [200]
    });
  }

  console.log('\n--- 23. RANKINGS ENDPOINT ---');
  await runTest('Generate Rankings', { url: '/api/rankings?exam_id=6', method: 'GET', role: 'admin', expected: [200] });

  console.log('\n--- 24. FEATURES ENDPOINTS ---');
  await runTest('Get All Features', { url: '/api/feature', method: 'GET', role: 'admin', expected: [200] });
  await runTest('Toggle Feature', { url: '/api/feature/toggle/add_settings', method: 'PUT', role: 'admin', body: { is_active: true }, expected: [200, 404] });

  console.log('\n--- 25. REPORTS ENDPOINTS ---');
  await runTest('Classes for Datewise Report', { url: '/api/reports/student/classes-for-datewise-report', method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Subjects & Students for Datewise Report', { url: ctx => `/api/reports/student/subjects-and-students-for-datewise-report?class_id=${ctx.class.id || 98}&semester=1`, method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Student Datewise Report', { url: ctx => `/api/reports/student/date-wise-report?student_id=${ctx.student.student_id || '23BCA001'}&class_id=103&subject_id=SUBBCA021&month=4`, method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Classwise Report', { url: ctx => `/api/reports/student/class-wise-report?class_id=103&subject_id=SUBBCA021&month=4`, method: 'GET', role: 'faculty', expected: [200] });
  await runTest('Overall Classwise Report', { url: ctx => `/api/reports/student/overall-class-wise?class_id=${ctx.class.id || 98}`, method: 'GET', role: 'faculty', expected: [200] });

  console.log('\n--- 26. PASSWORD RESET ENDPOINTS ---');
  let resetToken = null;
  const sendOtpRes1 = await runTest('Send OTP (/reset-password)', {
    url: '/reset-password/send-otp',
    method: 'POST',
    body: { username: 'ADMINBCA001' },
    expected: [200]
  });
  if (sendOtpRes1.responseBody?.token) resetToken = sendOtpRes1.responseBody.token;
  await runTest('Verify OTP (/reset-password)', {
    url: '/reset-password/verify-otp',
    method: 'POST',
    body: { token: resetToken || 'dummy.jwt.token', otp: '000000', newPassword: 'NewPassword@123' },
    expected: [400, 401] // Safely tests invalid OTP rejection
  });
  const sendOtpRes2 = await runTest('Send OTP (/api/reset-password)', {
    url: '/api/reset-password/send-otp',
    method: 'POST',
    body: { username: 'ADMINBCA001' },
    expected: [200]
  });
  await runTest('Verify OTP (/api/reset-password)', {
    url: '/api/reset-password/verify-otp',
    method: 'POST',
    body: { token: sendOtpRes2.responseBody?.token || 'dummy.jwt.token', otp: '000000', newPassword: 'NewPassword@123' },
    expected: [400, 401]
  });

  // SUMMARY
  const passed = results.filter(r => r.ok).length;
  const failed = results.filter(r => !r.ok).length;
  console.log('\n======================================================');
  console.log(`TOTAL ENDPOINTS TESTED: ${results.length}`);
  console.log(`PASSED: ${passed}`);
  console.log(`FAILED: ${failed}`);
  console.log('======================================================\n');

  if (failed > 0) {
    console.log('Failures list:');
    results.filter(r => !r.ok).forEach(f => {
      console.log(`- [${f.id}] ${f.method} ${f.endpoint} -> status ${f.status} (${f.errorMsg})`);
    });
  }

  server.close();
  process.exit(failed > 0 ? 1 : 0);
}

runAllTests().catch(err => {
  console.error('Test execution fatal error:', err);
  if (server) server.close();
  process.exit(1);
});
