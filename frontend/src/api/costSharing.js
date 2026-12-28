/**
 * Cost-sharing API service.
 *
 * One place for the `/api/cost-sharing` contract so pages never build URLs or
 * unpack response envelopes themselves. Uses the shared axios instance, so the
 * existing auth (HTTP-only cookie + optional bearer token) and the 401 redirect
 * interceptor apply unchanged.
 *
 * Verified against `backend/src/routes/costSharingRoutes.js`:
 *
 *   POST   /agreements                          manager  → { success, data }
 *   GET    /agreements?academic_year&semester&clearance_status&student_id
 *                                               manager  → { success, count, data }
 *   GET    /agreements/:agreementId              manager | owning student
 *   PUT    /agreements/:agreementId              manager
 *   PATCH  /agreements/:agreementId/sign         manager | owning student
 *   PATCH  /agreements/:agreementId/clearance    manager  { clearance_status, remarks }
 *   GET    /students/:studentId/agreements       manager | owning student
 *   GET    /students/:studentId/summary          manager | owning student
 *   GET    /students/:studentId/eligibility?academic_year&semester
 *                                               manager | owning student
 *
 * The API has no delete endpoint (agreements are an auditable financial record)
 * and no aggregation/pagination endpoint — see the module report.
 */
import api from "./axios";

const BASE = "/api/cost-sharing";

const unwrap = (response) => response.data;

export const listAgreements = async (filters = {}) => {
  const params = {};
  if (filters.student_id) params.student_id = filters.student_id;
  if (filters.academic_year) params.academic_year = filters.academic_year;
  if (filters.semester) params.semester = filters.semester;
  if (filters.clearance_status) params.clearance_status = filters.clearance_status;

  const response = await api.get(`${BASE}/agreements`, { params });
  return unwrap(response);
};

export const getAgreement = async (agreementId) => {
  const response = await api.get(`${BASE}/agreements/${encodeURIComponent(agreementId)}`);
  return unwrap(response)?.data ?? null;
};

export const createAgreement = async (payload) => {
  const response = await api.post(`${BASE}/agreements`, payload);
  return unwrap(response)?.data ?? null;
};

export const updateAgreement = async (agreementId, payload) => {
  const response = await api.put(`${BASE}/agreements/${encodeURIComponent(agreementId)}`, payload);
  return unwrap(response)?.data ?? null;
};

export const signAgreement = async (agreementId) => {
  const response = await api.patch(`${BASE}/agreements/${encodeURIComponent(agreementId)}/sign`);
  return unwrap(response)?.data ?? null;
};

export const updateClearance = async (agreementId, { clearance_status, remarks }) => {
  const response = await api.patch(
    `${BASE}/agreements/${encodeURIComponent(agreementId)}/clearance`,
    { clearance_status, remarks },
  );
  return unwrap(response)?.data ?? null;
};

export const listStudentAgreements = async (studentId, filters = {}) => {
  const params = {};
  if (filters.academic_year) params.academic_year = filters.academic_year;
  if (filters.semester) params.semester = filters.semester;
  if (filters.clearance_status) params.clearance_status = filters.clearance_status;

  const response = await api.get(
    `${BASE}/students/${encodeURIComponent(studentId)}/agreements`,
    { params },
  );
  return unwrap(response);
};

export const getStudentSummary = async (studentId) => {
  const response = await api.get(`${BASE}/students/${encodeURIComponent(studentId)}/summary`);
  return unwrap(response)?.data ?? null;
};

/**
 * Registration eligibility for one academic period.
 * `period` must be `{ academic_year: "YYYY/YYYY", semester: "I" | "II" }`.
 */
export const getEligibility = async (studentId, period) => {
  const response = await api.get(
    `${BASE}/students/${encodeURIComponent(studentId)}/eligibility`,
    { params: { academic_year: period?.academic_year, semester: period?.semester } },
  );
  return unwrap(response)?.data ?? null;
};

export default {
  listAgreements,
  getAgreement,
  createAgreement,
  updateAgreement,
  signAgreement,
  updateClearance,
  listStudentAgreements,
  getStudentSummary,
  getEligibility,
};
