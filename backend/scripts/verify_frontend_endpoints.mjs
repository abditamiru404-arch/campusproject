import authRoutes from "../src/routes/authRoutes.js";
import studentRoutes from "../src/routes/studentRoutes.js";
import facultyRoutes from "../src/routes/facultyRoutes.js";
import timetableRoutes from "../src/routes/timetableRoutes.js";
import classRoutes from "../src/routes/classRoutes.js";
import notificationRoutes from "../src/routes/notificationRoutes.js";
import profilePictureRoutes from "../src/routes/profilePictureRoutes.js";
import dashboardRoutes from "../src/routes/dashboardRoutes.js";
import subjectRoutes from "../src/routes/subjectRoutes.js";
import studentReportRoutes from "../src/routes/studentReportRoutes.js";
import feeSatuseRoutes from "../src/routes/feeStatusRoutes.js";
import sessionPlanningRoutes from "../src/routes/sessionPlanningRoutes.js";
import attdanceRoutes from "../src/routes/attendanceRoutes.js";
import eventsRoutes from "../src/routes/eventsRoutes.js";
import subjectComponentRoutes from "../src/routes/subjectComponentRoutes.js";
import examRoutes from "../src/routes/examRoutes.js";
import marksRoutes from "../src/routes/marksRoutes.js";
import examtimetableRoutes from "../src/routes/examTimetableRoutes.js";
import resultRoutes from "../src/routes/resultRoutes.js";
import feedbackRoutes from "../src/routes/feedbackRoutes.js";
import backlogRoutes from "../src/routes/backlogRoutes.js";
import studentResultRoutes from "../src/routes/studentResultRoutes.js";
import learningMaterialRoutes from "../src/routes/learningMaterialRoutes.js";
import hallticketRoutes from "../src/routes/hallticketRoutes.js";
import rankingRoutes from "../src/routes/rankingRoutes.js";
import printFeeRoutes from "../src/routes/printFeeRoutes.js";
import passwordResetRoutes from "../src/routes/passwordResetRoutes.js";
import featureFlagRoutes from "../src/routes/featureFlagRoutes.js";

import fs from "fs";
import path from "path";

const mounts = [
  { prefix: "/api/auth", router: authRoutes },
  { prefix: "/api/students", router: studentRoutes },
  { prefix: "/api/faculties", router: facultyRoutes },
  { prefix: "/api/timetables", router: timetableRoutes },
  { prefix: "/api/classes", router: classRoutes },
  { prefix: "/api/notifications", router: notificationRoutes },
  { prefix: "/api/profile", router: profilePictureRoutes },
  { prefix: "/api/dashboard", router: dashboardRoutes },
  { prefix: "/api/subjects", router: subjectRoutes },
  { prefix: "/api/reports", router: studentReportRoutes },
  { prefix: "/api/fee", router: feeSatuseRoutes },
  { prefix: "/api/session", router: sessionPlanningRoutes },
  { prefix: "/api/attendance", router: attdanceRoutes },
  { prefix: "/api/event", router: eventsRoutes },
  { prefix: "/api/components", router: subjectComponentRoutes },
  { prefix: "/api/exams", router: examRoutes },
  { prefix: "/api/marks", router: marksRoutes },
  { prefix: "/api/exam-timetable", router: examtimetableRoutes },
  { prefix: "/api/results", router: resultRoutes },
  { prefix: "/api/feedback", router: feedbackRoutes },
  { prefix: "/api/backlogs", router: backlogRoutes },
  { prefix: "/api/student-results", router: studentResultRoutes },
  { prefix: "/api/learning-materials", router: learningMaterialRoutes },
  { prefix: "/api/hall-tickets", router: hallticketRoutes },
  { prefix: "/api/rankings", router: rankingRoutes },
  { prefix: "/api/fee-receipts", router: printFeeRoutes },
  { prefix: "/reset-password", router: passwordResetRoutes },
  { prefix: "/api/reset-password", router: passwordResetRoutes },
  { prefix: "/api/feature", router: featureFlagRoutes },
];

const allEndpoints = [{ method: "GET", path: "/" }];
for (const m of mounts) {
  for (const layer of m.router.stack) {
    if (layer.route) {
      const routePath = layer.route.path;
      for (const method of Object.keys(layer.route.methods)) {
        allEndpoints.push({
          method: method.toUpperCase(),
          path: (m.prefix + (routePath === "/" ? "" : routePath)).replace(/\/+/g, "/").replace(/\/$/, "") || "/"
        });
      }
    }
  }
}

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const full = path.join(dir, file);
    const stat = fs.statSync(full);
    if (stat && stat.isDirectory()) results = results.concat(walk(full));
    else if (/\.(jsx|js|ts|tsx)$/.test(file)) results.push(full);
  });
  return results;
}

const frontendFiles = walk("../frontend/src");
const calls = [];
const regex = /api\s*\.\s*(get|post|put|patch|delete)\s*\(\s*[`"'\''"]([^`"'\''"?]+)/gs;

frontendFiles.forEach(file => {
  const content = fs.readFileSync(file, "utf8");
  let match;
  while ((match = regex.exec(content)) !== null) {
    calls.push({
      file: path.relative("../", file),
      method: match[1].toUpperCase(),
      url: match[2]
    });
  }
});

const uniqueCalls = [...new Set(calls.map(c => `${c.method} ${c.url}`))];

const expressRoutes = allEndpoints.map(e => {
  const cleanPath = (e.path.endsWith("/") && e.path.length > 1) ? e.path.slice(0, -1) : e.path;
  const patternStr = "^" + cleanPath.replace(/:[a-zA-Z0-9_]+/g, "[^/]+") + "/?$";
  return {
    method: e.method,
    original: e.path,
    pattern: new RegExp(patternStr)
  };
});

console.log("Checking " + uniqueCalls.length + " unique frontend API endpoints against " + expressRoutes.length + " backend routes...");

const unmatched = [];
uniqueCalls.forEach(call => {
  const [method, url] = call.split(" ");
  const normalizedUrl = url.replace(/\$\{[^}]+\}/g, "test-param");
  const cleanUrl = (normalizedUrl.endsWith("/") && normalizedUrl.length > 1) ? normalizedUrl.slice(0, -1) : normalizedUrl;
  
  const matched = expressRoutes.some(r => {
    return (r.method === method || r.method === "ALL") && r.pattern.test(cleanUrl);
  });

  if (!matched) {
    unmatched.push(call);
  }
});

if (unmatched.length === 0) {
  console.log("SUCCESS: All " + uniqueCalls.length + " frontend endpoints match backend routes perfectly!");
  process.exit(0);
} else {
  console.log("UNMATCHED (" + unmatched.length + "):");
  unmatched.forEach(u => console.log("  *", u));
  process.exit(1);
}
