import { useMemo, useState } from "react";
import { Info } from "lucide-react";
import { FormActions, FormField, FormSection } from "../../ui/common/FormField";
import { EmptyState, InlineNotice, LoadingState } from "../../ui/common/States";
import {
  BENEFICIARY_STATUS_OPTIONS,
  COST_SHARING_SEMESTER_OPTIONS,
  SERVICE_TYPE_OPTIONS,
} from "../../config/costSharing";
import {
  calculateDisplayTotal,
  formatMoney,
  validateAmountInput,
} from "../../utils/costSharing";

const COST_FIELDS = [
  { key: "tuition_cost", label: "Tuition cost", hint: "Amount the student contributes for tuition." },
  { key: "food_cost", label: "Food cost", hint: "Amount for the food service arrangement." },
  { key: "dormitory_cost", label: "Dormitory cost", hint: "Amount for the dormitory arrangement." },
];

const emptyValues = {
  student_id: "",
  academic_year: "",
  semester: "I",
  beneficiary_status: "REGULAR_COST_SHARING",
  food_service_type: "NONE",
  dormitory_service_type: "NONE",
  tuition_cost: "0.00",
  food_cost: "0.00",
  dormitory_cost: "0.00",
  remarks: "",
};

/**
 * CostSharingAgreementForm — create/update an agreement.
 *
 * Validation mirrors the API (`backend/src/services/costSharingService.js`):
 * academic year `YYYY/YYYY` with consecutive years, semester I/II, amounts
 * non-negative with at most two decimals. The student and the academic period can
 * only be chosen when creating: `PUT /agreements/:id` updates the beneficiary
 * status, service arrangements, amounts and remarks — it does not move an
 * agreement to another student or period.
 *
 * The displayed total is display-only; the payload never carries
 * `total_obligation`, so the server calculation stays authoritative.
 */
const CostSharingAgreementForm = ({
  mode = "create",
  initialValues,
  students = [],
  studentsLoading = false,
  studentsError = null,
  studentsUnavailable = false,
  onReloadStudents,
  academicYearSuggestions = [],
  onSubmit,
  onCancel,
  submitting = false,
  serverError = null,
}) => {
  const isEdit = mode === "edit";
  const [values, setValues] = useState({ ...emptyValues, ...(initialValues || {}) });
  const [touched, setTouched] = useState({});
  const [studentQuery, setStudentQuery] = useState("");

  const update = (key, value) => setValues((previous) => ({ ...previous, [key]: value }));

  const filteredStudents = useMemo(() => {
    const term = studentQuery.trim().toLowerCase();
    if (!term) return students.slice(0, 25);
    return students
      .filter((student) =>
        [student.student_id, student.name, student.department_id]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(term)),
      )
      .slice(0, 25);
  }, [students, studentQuery]);

  const selectedStudent = useMemo(
    () => students.find((student) => student.student_id === values.student_id) || null,
    [students, values.student_id],
  );

  const errors = useMemo(() => {
    const next = {};

    if (!isEdit && !values.student_id) {
      next.student_id = "Select the student this agreement belongs to.";
    }

    if (!isEdit) {
      const year = String(values.academic_year || "").trim();
      if (!year) {
        next.academic_year = "Academic year is required.";
      } else if (!/^\d{4}\/\d{4}$/.test(year)) {
        next.academic_year = "Use the format YYYY/YYYY, for example 2026/2027.";
      } else {
        const [start, end] = year.split("/").map(Number);
        if (end !== start + 1) {
          next.academic_year = "The second year must be exactly one year after the first.";
        }
      }

      if (!COST_SHARING_SEMESTER_OPTIONS.some((option) => option.value === values.semester)) {
        next.semester = "Select Semester I or Semester II.";
      }
    }

    COST_FIELDS.forEach(({ key }) => {
      const result = validateAmountInput(values[key]);
      if (!result.valid) next[key] = result.message;
    });

    if (!BENEFICIARY_STATUS_OPTIONS.some((option) => option.value === values.beneficiary_status)) {
      next.beneficiary_status = "Select a beneficiary status.";
    }
    [["food_service_type", "food"], ["dormitory_service_type", "dormitory"]].forEach(([key, name]) => {
      if (!SERVICE_TYPE_OPTIONS.some((option) => option.value === values[key])) {
        next[key] = `Select the ${name} service arrangement.`;
      }
    });

    return next;
  }, [values, isEdit]);

  const hasErrors = Object.keys(errors).length > 0;
  const displayTotal = calculateDisplayTotal(values);
  const showError = (key) => (touched[key] || touched.__submit ? errors[key] : undefined);

  const handleSubmit = (event) => {
    event.preventDefault();
    setTouched((previous) => ({ ...previous, __submit: true }));
    if (hasErrors || submitting) return;

    const payload = {
      beneficiary_status: values.beneficiary_status,
      food_service_type: values.food_service_type,
      dormitory_service_type: values.dormitory_service_type,
      tuition_cost: String(values.tuition_cost || "0").trim() || "0",
      food_cost: String(values.food_cost || "0").trim() || "0",
      dormitory_cost: String(values.dormitory_cost || "0").trim() || "0",
      remarks: values.remarks?.trim() ? values.remarks.trim() : null,
    };

    if (!isEdit) {
      payload.student_id = values.student_id;
      payload.academic_year = String(values.academic_year).trim();
      payload.semester = values.semester;
    }

    onSubmit?.(payload);
  };

  return (
    <form onSubmit={handleSubmit} className="ui-card ui-card-pad space-y-4" noValidate>
      {serverError && (
        <InlineNotice tone="danger" title="The agreement could not be saved">
          {serverError}
        </InlineNotice>
      )}

      <FormSection
        title="Student and academic period"
        description={
          isEdit
            ? "The student and academic period identify the agreement and cannot be changed after creation."
            : "Choose an existing student, then the academic year and semester the agreement covers."
        }
      >
        {isEdit ? (
          <div className="form-field">
            <p className="ui-label">Student</p>
            <p className="text-sm text-[var(--text-primary)]">
              {selectedStudent?.name || initialValues?.student?.name || "—"}{" "}
              <span className="font-mono text-xs text-[var(--text-muted)]">
                ({values.student_id})
              </span>
            </p>
          </div>
        ) : (
          studentsUnavailable ? (
            <FormField
              label="Student ID"
              htmlFor="cs-student-id"
              required
              error={showError("student_id")}
              hint="The student directory is not available to your role through the API, so enter the ID directly. The server rejects an ID that does not exist."
              className="md:col-span-2"
            >
              <input
                id="cs-student-id"
                className="ui-input font-mono"
                placeholder="e.g. STU001"
                value={values.student_id}
                onChange={(event) => update("student_id", event.target.value.trim())}
                onBlur={() => setTouched((previous) => ({ ...previous, student_id: true }))}
                aria-invalid={showError("student_id") ? "true" : undefined}
                disabled={submitting}
                autoComplete="off"
              />
            </FormField>
          ) : (
          <>
            <FormField
              label="Find student"
              htmlFor="cs-student-search"
              hint="Search by student ID, name or department."
            >
              <input
                id="cs-student-search"
                type="search"
                className="ui-input"
                placeholder="e.g. STU001"
                value={studentQuery}
                onChange={(event) => setStudentQuery(event.target.value)}
                autoComplete="off"
                disabled={submitting}
              />
            </FormField>

            <FormField
              label="Student"
              htmlFor="cs-student"
              required
              error={showError("student_id")}
              hint={
                selectedStudent
                  ? `${selectedStudent.name} · ${selectedStudent.department_id || "no department"}`
                  : undefined
              }
            >
              <select
                id="cs-student"
                className="ui-select"
                value={values.student_id}
                onChange={(event) => update("student_id", event.target.value)}
                onBlur={() => setTouched((previous) => ({ ...previous, student_id: true }))}
                aria-invalid={showError("student_id") ? "true" : undefined}
                disabled={submitting || studentsLoading}
              >
                <option value="">
                  {studentsLoading
                    ? "Loading students…"
                    : filteredStudents.length === 0
                      ? "No matching student"
                      : "Select a student"}
                </option>
                {filteredStudents.map((student) => (
                  <option key={student.student_id} value={student.student_id}>
                    {student.student_id} — {student.name}
                  </option>
                ))}
              </select>
            </FormField>
          </>
          )
        )}

        <FormField
          label="Academic year"
          htmlFor="cs-academic-year"
          required={!isEdit}
          error={showError("academic_year")}
          hint="Cost-sharing agreements use YYYY/YYYY, e.g. 2026/2027."
        >
          <input
            id="cs-academic-year"
            className="ui-input"
            placeholder="2026/2027"
            value={values.academic_year}
            onChange={(event) => update("academic_year", event.target.value)}
            onBlur={() => setTouched((previous) => ({ ...previous, academic_year: true }))}
            aria-invalid={showError("academic_year") ? "true" : undefined}
            readOnly={isEdit}
            disabled={submitting}
            list="cs-academic-year-options"
            inputMode="numeric"
          />
          <datalist id="cs-academic-year-options">
            {academicYearSuggestions.map((year) => (
              <option key={year} value={year} />
            ))}
          </datalist>
        </FormField>

        <FormField
          label="Semester"
          htmlFor="cs-semester"
          required={!isEdit}
          error={showError("semester")}
        >
          <select
            id="cs-semester"
            className="ui-select"
            value={values.semester}
            onChange={(event) => update("semester", event.target.value)}
            aria-invalid={showError("semester") ? "true" : undefined}
            disabled={submitting || isEdit}
          >
            {COST_SHARING_SEMESTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </FormField>
      </FormSection>

      <FormSection title="Arrangements">
        <FormField
          label="Beneficiary status"
          htmlFor="cs-beneficiary"
          required
          error={showError("beneficiary_status")}
        >
          <select
            id="cs-beneficiary"
            className="ui-select"
            value={values.beneficiary_status}
            onChange={(event) => update("beneficiary_status", event.target.value)}
            aria-invalid={showError("beneficiary_status") ? "true" : undefined}
            disabled={submitting}
          >
            {BENEFICIARY_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </FormField>

        <FormField
          label="Food service"
          htmlFor="cs-food-service"
          required
          error={showError("food_service_type")}
        >
          <select
            id="cs-food-service"
            className="ui-select"
            value={values.food_service_type}
            onChange={(event) => update("food_service_type", event.target.value)}
            aria-invalid={showError("food_service_type") ? "true" : undefined}
            disabled={submitting}
          >
            {SERVICE_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </FormField>

        <FormField
          label="Dormitory service"
          htmlFor="cs-dormitory-service"
          required
          error={showError("dormitory_service_type")}
        >
          <select
            id="cs-dormitory-service"
            className="ui-select"
            value={values.dormitory_service_type}
            onChange={(event) => update("dormitory_service_type", event.target.value)}
            aria-invalid={showError("dormitory_service_type") ? "true" : undefined}
            disabled={submitting}
          >
            {SERVICE_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </FormField>
      </FormSection>

      <FormSection title="Costs">
        {COST_FIELDS.map(({ key, label, hint }) => (
          <FormField
            key={key}
            label={label}
            htmlFor={`cs-${key}`}
            required
            error={showError(key)}
            hint={hint}
          >
            <input
              id={`cs-${key}`}
              className="ui-input tabular-nums"
              inputMode="decimal"
              value={values[key]}
              onChange={(event) => update(key, event.target.value)}
              onBlur={() => setTouched((previous) => ({ ...previous, [key]: true }))}
              aria-invalid={showError(key) ? "true" : undefined}
              disabled={submitting}
            />
          </FormField>
        ))}
      </FormSection>

      <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] p-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Total obligation (tuition + food + dormitory)
          </p>
          <p className="text-lg font-bold tabular-nums text-[var(--text-primary)]">
            {formatMoney(displayTotal)}
          </p>
        </div>
        <p className="mt-1 flex items-start gap-2 text-xs leading-relaxed text-[var(--text-muted)]">
          <Info size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
          Shown for guidance while typing. The server recalculates the total from
          the three amounts and returns it with the saved agreement. This is the
          agreed obligation, not a paid amount or an outstanding balance.
        </p>
      </div>

      <FormField label="Administrative remarks" htmlFor="cs-remarks" hint="Optional. Visible to staff and to the student.">
        <textarea
          id="cs-remarks"
          className="ui-textarea"
          rows={3}
          value={values.remarks}
          onChange={(event) => update("remarks", event.target.value)}
          disabled={submitting}
        />
      </FormField>

      {studentsError && (
        <div className="space-y-2">
          <EmptyState
            title="The student list could not be loaded"
            description={studentsError}
            action={
              onReloadStudents ? (
                <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={onReloadStudents}>
                  Try again
                </button>
              ) : null
            }
          />
        </div>
      )}

      {studentsLoading && !isEdit && <LoadingState label="Loading students…" />}

      <FormActions>
        <button type="button" className="ui-btn ui-btn-secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
        <button type="submit" className="ui-btn ui-btn-primary" disabled={submitting || hasErrors}>
          {submitting
            ? isEdit
              ? "Updating…"
              : "Saving…"
            : isEdit
              ? "Update agreement"
              : "Save agreement"}
        </button>
      </FormActions>

      {hasErrors && touched.__submit && (
        <p className="ui-error-text" role="alert">
          Check the highlighted fields before saving.
        </p>
      )}
    </form>
  );
};

export default CostSharingAgreementForm;
