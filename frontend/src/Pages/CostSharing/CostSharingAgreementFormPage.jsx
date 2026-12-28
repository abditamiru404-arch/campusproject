import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import CostSharingAgreementForm from "../../Components/costSharing/CostSharingAgreementForm";
import { ErrorState, LoadingState } from "../../ui/common/States";
import api from "../../api/axios";
import { createAgreement, getAgreement, updateAgreement } from "../../api/costSharing";
import { useAsyncData } from "../../hooks/useAsyncData";
import { useToast } from "../../context/ToastContext";
import { getApiErrorMessage } from "../../utils/apiError";
import { toCostSharingAcademicYear } from "../../utils/costSharing";

/**
 * Create / edit an agreement.
 *
 * Route shape (inside a panel): `…/CostSharingAgreements/new` and
 * `…/CostSharingAgreements/:agreementId/edit`.
 *
 * Students are loaded from the existing `GET /api/students` endpoint — the SIS has
 * no cost-sharing-specific student search, and this is the same source the
 * registrar pages already use.
 */
const CostSharingAgreementFormPage = () => {
  const { agreementId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const isEdit = Boolean(agreementId);

  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState(null);

  const agreementRequest = useAsyncData(
    () => (isEdit ? getAgreement(agreementId) : Promise.resolve(null)),
    [agreementId],
  );

  /**
   * Student directory.
   *
   * There is no cost-sharing-specific student search, and the two SIS endpoints
   * have different gates:
   *   GET /api/registrar/students — Admin + Registrar (returns { success, data })
   *   GET /api/students           — Admin only            (returns a bare array)
   * A Finance Officer has neither, so the form falls back to manual student-ID
   * entry and the API rejects an ID that does not exist (404 STUDENT_NOT_FOUND).
   */
  const studentsRequest = useAsyncData(async () => {
    try {
      const response = await api.get("/api/registrar/students");
      const payload = response.data;
      const list = Array.isArray(payload) ? payload : payload?.data || [];
      return { students: list, blocked: false };
    } catch (error) {
      const status = error?.response?.status;
      if (status !== 403 && status !== 404) throw error;
      try {
        const response = await api.get("/api/students");
        const payload = response.data;
        return { students: Array.isArray(payload) ? payload : payload?.data || [], blocked: false };
      } catch (fallbackError) {
        const fallbackStatus = fallbackError?.response?.status;
        if (fallbackStatus === 403 || fallbackStatus === 404) {
          return { students: [], blocked: true };
        }
        throw fallbackError;
      }
    }
  }, [isEdit]);

  const students = useMemo(() => studentsRequest.data?.students || [], [studentsRequest.data]);
  const studentsUnavailable = Boolean(studentsRequest.data?.blocked);

  const academicYearSuggestions = useMemo(() => {
    const years = new Set();
    students.forEach((student) => {
      if (student.admission_year) {
        const start = Number(student.admission_year);
        if (Number.isFinite(start)) {
          const year = `${start}/${start + 1}`;
          if (toCostSharingAcademicYear(year)) years.add(year);
        }
      }
    });
    const currentYear = new Date().getFullYear();
    for (let offset = 0; offset < 4; offset += 1) {
      years.add(`${currentYear - 1 + offset}/${currentYear + offset}`);
    }
    return [...years].sort();
  }, [students]);

  const agreement = agreementRequest.data;

  useEffect(() => {
    setServerError(null);
  }, [agreementId]);

  const initialValues = useMemo(() => {
    if (!isEdit) {
      // Deep link from a student's summary page: preselect that student.
      const preselected = searchParams.get("student_id");
      return preselected ? { student_id: preselected } : undefined;
    }
    if (!agreement) return undefined;
    return {
      student_id: agreement.student_id,
      academic_year: agreement.academic_year,
      semester: agreement.semester,
      beneficiary_status: agreement.beneficiary_status,
      food_service_type: agreement.food_service_type,
      dormitory_service_type: agreement.dormitory_service_type,
      tuition_cost: String(agreement.tuition_cost ?? "0.00"),
      food_cost: String(agreement.food_cost ?? "0.00"),
      dormitory_cost: String(agreement.dormitory_cost ?? "0.00"),
      remarks: agreement.remarks || "",
      student: agreement.student,
    };
  }, [agreement, isEdit, searchParams]);

  const handleSubmit = async (payload) => {
    setSubmitting(true);
    setServerError(null);
    try {
      const saved = isEdit
        ? await updateAgreement(agreementId, payload)
        : await createAgreement(payload);

      showToast(isEdit ? "Agreement updated" : "Agreement created");
      navigate(`../CostSharingAgreements/${saved?.agreement_id || agreementId}`);
    } catch (error) {
      const message = getApiErrorMessage(error, "The agreement could not be saved.");
      setServerError(message);
      showToast(message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const title = isEdit ? "Edit cost-sharing agreement" : "New cost-sharing agreement";
  const description = isEdit
    ? "Update the beneficiary status, service arrangements, amounts or remarks. Changing any of them resets signing and clearance, as required by the API."
    : "Record a student's cost-sharing obligation for one academic year and semester.";

  return (
    <DashboardChildPageTemplate title={title} description={description} width="max-w-4xl" showBackButton={false}>
      {isEdit && agreementRequest.loading && <LoadingState label="Loading agreement…" />}

      {isEdit && agreementRequest.error && (
        <ErrorState
          title="Agreement could not be loaded"
          message={getApiErrorMessage(agreementRequest.error)}
          onRetry={agreementRequest.reload}
        />
      )}

      {(!isEdit || (!agreementRequest.loading && agreement)) && (
        <CostSharingAgreementForm
          key={agreementId || "new"}
          mode={isEdit ? "edit" : "create"}
          initialValues={initialValues}
          students={students}
          studentsLoading={studentsRequest.loading}
          studentsError={
            studentsRequest.error ? getApiErrorMessage(studentsRequest.error, "The student list could not be loaded.") : null
          }
          studentsUnavailable={studentsUnavailable}
          onReloadStudents={studentsRequest.reload}
          academicYearSuggestions={academicYearSuggestions}
          onSubmit={handleSubmit}
          onCancel={() =>
            navigate(
              isEdit ? `../CostSharingAgreements/${agreementId}` : "../CostSharingAgreements",
            )
          }
          submitting={submitting}
          serverError={serverError}
        />
      )}
    </DashboardChildPageTemplate>
  );
};

export default CostSharingAgreementFormPage;
