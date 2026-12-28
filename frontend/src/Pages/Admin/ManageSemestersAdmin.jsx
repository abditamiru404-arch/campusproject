import { useMemo, useState } from "react";
import { CalendarDays, CheckCircle2, Lock } from "lucide-react";
import api from "../../api/axios";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import DataTable from "../../ui/common/DataTable";
import { EmptyState, ErrorState, LoadingState } from "../../ui/common/States";
import { StatusBadge } from "../../ui/common/StatusBadge";
import { FormField } from "../../ui/common/FormField";
import useAsyncData from "../../hooks/useAsyncData";
import { getApiErrorMessage } from "../../utils/apiError";
import { useToast } from "../../context/ToastContext";
import { useConfirm } from "../../context/ConfirmContext";

/**
 * Academic terms (semesters).
 *
 * Backend contract verified against `backend/src/routes/semesterRoutes.js`:
 *   GET    /api/semesters
 *   POST   /api/semesters            (all date fields REQUIRED)
 *   PUT    /api/semesters/:id
 *   PATCH  /api/semesters/:id/activate
 *   PATCH  /api/semesters/:id/close
 * There is no DELETE route — the old "delete" button could never work, so it
 * has been replaced by an explicit note instead of a silent 404.
 *
 * Integration bugs fixed here:
 *   • create/update used PATCH on `/:id` → 404; now PUT, as the router defines
 *   • the create payload omitted `add_drop_deadline`, which the server schema
 *     requires — creating a term therefore always failed validation
 *   • the term list offered "Winter", which the backend enum rejects
 *   • `const termOptions = …; termOptions = res.data…` reassigned a const
 *     (runtime TypeError) while fetching a non-existent `/api/terms`
 */
const TERM_OPTIONS = ["Fall", "Spring", "Summer"];

const emptyForm = () => ({
  academic_year: "",
  term: "Fall",
  start_date: "",
  end_date: "",
  add_drop_deadline: "",
});

const ManageSemestersAdmin = () => {
  const { showToast } = useToast();
  const { showConfirm } = useConfirm();

  const [form, setForm] = useState(emptyForm);
  const [creating, setCreating] = useState(false);
  const [actionId, setActionId] = useState(null);
  const [editing, setEditing] = useState(null); // { semester_id, ...fields }

  const { data, loading, error, reload } = useAsyncData(async () => {
    const res = await api.get("/api/semesters");
    return res.data?.data || [];
  }, []);

  const semesters = Array.isArray(data) ? data : [];
  const activeTerm = useMemo(() => semesters.find((term) => term.is_active), [semesters]);

  const validate = (values) => {
    if (!values.academic_year || values.academic_year.trim().length < 4) {
      return "Enter an academic year such as 2026-2027.";
    }
    if (!values.start_date || !values.end_date) return "Start and end dates are required.";
    if (values.end_date <= values.start_date) return "End date must be after the start date.";
    if (!values.add_drop_deadline) return "Add/drop deadline is required.";
    return null;
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    const validationError = validate(form);
    if (validationError) {
      showToast(validationError, "error");
      return;
    }

    setCreating(true);
    try {
      await api.post("/api/semesters", {
        academic_year: form.academic_year.trim(),
        term: form.term,
        start_date: form.start_date,
        end_date: form.end_date,
        add_drop_deadline: form.add_drop_deadline,
      });
      showToast("Academic term created.", "success");
      setForm(emptyForm());
      reload();
    } catch (err) {
      showToast(getApiErrorMessage(err, "The academic term could not be created."), "error");
    } finally {
      setCreating(false);
    }
  };

  const handleUpdate = async (event) => {
    event.preventDefault();
    if (!editing) return;

    const validationError = validate(editing);
    if (validationError) {
      showToast(validationError, "error");
      return;
    }

    setCreating(true);
    try {
      await api.put(`/api/semesters/${editing.semester_id}`, {
        academic_year: editing.academic_year.trim(),
        term: editing.term,
        start_date: editing.start_date,
        end_date: editing.end_date,
        add_drop_deadline: editing.add_drop_deadline,
      });
      showToast("Academic term updated.", "success");
      setEditing(null);
      reload();
    } catch (err) {
      showToast(getApiErrorMessage(err, "The academic term could not be updated."), "error");
    } finally {
      setCreating(false);
    }
  };

  const setTermStatus = (term, action) => {
    const activating = action === "activate";
    showConfirm({
      title: activating ? "Activate academic term" : "Close academic term",
      message: activating
        ? `Make ${term.academic_year} · ${term.term} the active term? All other terms will be deactivated and become read-only for grading.`
        : `Close ${term.academic_year} · ${term.term}? Closed terms become a read-only archive: attendance, marks and results can no longer be edited.`,
      confirmLabel: activating ? "Activate" : "Close term",
      tone: activating ? "primary" : "danger",
      onConfirm: async () => {
        setActionId(term.semester_id);
        try {
          await api.patch(`/api/semesters/${term.semester_id}/${activating ? "activate" : "close"}`);
          showToast(
            activating ? "Academic term activated." : "Academic term closed.",
            "success",
          );
          reload();
        } catch (err) {
          showToast(getApiErrorMessage(err, "The term status could not be changed."), "error");
        } finally {
          setActionId(null);
        }
      },
    });
  };

  const columns = [
    {
      key: "academic_year",
      header: "Academic year",
      className: "font-medium text-[var(--text-primary)] whitespace-nowrap",
    },
    { key: "term", header: "Term", className: "whitespace-nowrap" },
    { key: "start_date", header: "Starts", className: "whitespace-nowrap text-xs" },
    { key: "end_date", header: "Ends", className: "whitespace-nowrap text-xs" },
    {
      key: "add_drop_deadline",
      header: "Add/drop deadline",
      className: "whitespace-nowrap text-xs",
    },
    {
      key: "is_active",
      header: "Status",
      render: (term) => (
        <StatusBadge status={term.is_active ? "active" : "closed"} label={term.is_active ? "Active" : "Closed"} />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "whitespace-nowrap",
      render: (term) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            className="ui-btn ui-btn-secondary ui-btn-sm"
            onClick={() => setEditing({ ...term })}
            disabled={actionId === term.semester_id}
          >
            Edit
          </button>
          {term.is_active ? (
            <button
              type="button"
              className="ui-btn ui-btn-secondary ui-btn-sm"
              onClick={() => setTermStatus(term, "close")}
              disabled={actionId === term.semester_id}
            >
              <Lock size={13} aria-hidden="true" /> Close
            </button>
          ) : (
            <button
              type="button"
              className="ui-btn ui-btn-primary ui-btn-sm"
              onClick={() => setTermStatus(term, "activate")}
              disabled={actionId === term.semester_id}
            >
              <CheckCircle2 size={13} aria-hidden="true" /> Activate
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <DashboardChildPageTemplate
      title="Academic terms"
      desc="Create terms, publish add/drop deadlines and control which term is active."
      width="max-w-6xl"
    >
      <div className="space-y-4">
        {/* Current state */}
        <section className="ui-card ui-card-pad">
          <div className="flex flex-wrap items-center gap-3">
            <CalendarDays size={16} aria-hidden="true" className="text-[var(--text-muted)]" />
            <h2 className="ui-card-title">Active term</h2>
            {activeTerm ? (
              <span className="ui-badge ui-badge-success">
                {activeTerm.academic_year} · {activeTerm.term}
              </span>
            ) : (
              <span className="ui-badge ui-badge-warning">
                No active term — registration and grading are blocked
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            Only one term can be active at a time. Closing a term locks attendance, marks and
            results for that period into a read-only archive.
          </p>
        </section>

        {/* Create / edit */}
        <section className="ui-card ui-card-pad">
          <h2 className="ui-section-title">
            {editing ? `Edit ${editing.academic_year} · ${editing.term}` : "Create academic term"}
          </h2>

          <form onSubmit={editing ? handleUpdate : handleCreate} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <FormField label="Academic year" htmlFor="academic_year" required hint="e.g. 2026-2027">
              <input
                id="academic_year"
                className="ui-input"
                value={editing ? editing.academic_year : form.academic_year}
                onChange={(event) => {
                  const value = event.target.value;
                  editing
                    ? setEditing((previous) => ({ ...previous, academic_year: value }))
                    : setForm((previous) => ({ ...previous, academic_year: value }));
                }}
                placeholder="2026-2027"
              />
            </FormField>

            <FormField label="Term" htmlFor="term" required>
              <select
                id="term"
                className="ui-select"
                value={editing ? editing.term : form.term}
                onChange={(event) => {
                  const value = event.target.value;
                  editing
                    ? setEditing((previous) => ({ ...previous, term: value }))
                    : setForm((previous) => ({ ...previous, term: value }));
                }}
              >
                {TERM_OPTIONS.map((term) => (
                  <option key={term} value={term}>
                    {term}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Start date" htmlFor="start_date" required>
              <input
                id="start_date"
                type="date"
                className="ui-input"
                value={editing ? editing.start_date || "" : form.start_date}
                onChange={(event) => {
                  const value = event.target.value;
                  editing
                    ? setEditing((previous) => ({ ...previous, start_date: value }))
                    : setForm((previous) => ({ ...previous, start_date: value }));
                }}
              />
            </FormField>

            <FormField label="End date" htmlFor="end_date" required>
              <input
                id="end_date"
                type="date"
                className="ui-input"
                value={editing ? editing.end_date || "" : form.end_date}
                onChange={(event) => {
                  const value = event.target.value;
                  editing
                    ? setEditing((previous) => ({ ...previous, end_date: value }))
                    : setForm((previous) => ({ ...previous, end_date: value }));
                }}
              />
            </FormField>

            <FormField
              label="Add/drop deadline"
              htmlFor="add_drop_deadline"
              required
              hint="Registration closes after this date"
            >
              <input
                id="add_drop_deadline"
                type="date"
                className="ui-input"
                value={editing ? editing.add_drop_deadline || "" : form.add_drop_deadline}
                onChange={(event) => {
                  const value = event.target.value;
                  editing
                    ? setEditing((previous) => ({ ...previous, add_drop_deadline: value }))
                    : setForm((previous) => ({ ...previous, add_drop_deadline: value }));
                }}
              />
            </FormField>

            <div className="flex items-end gap-2">
              <button type="submit" className="ui-btn ui-btn-primary" disabled={creating}>
                {creating ? "Saving…" : editing ? "Save changes" : "Create term"}
              </button>
              {editing && (
                <button
                  type="button"
                  className="ui-btn ui-btn-secondary"
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        {/* List */}
        <section>
          <h2 className="ui-card-title mb-2">All academic terms</h2>

          {loading ? (
            <div className="ui-card">
              <LoadingState label="Loading academic terms…" variant="skeleton" rows={5} />
            </div>
          ) : error ? (
            <div className="ui-card">
              <ErrorState
                message={getApiErrorMessage(error, "Academic terms could not be loaded.")}
                onRetry={reload}
              />
            </div>
          ) : semesters.length === 0 ? (
            <div className="ui-card">
              <EmptyState
                title="No academic terms yet"
                description="Create the first term above so that registration, attendance and grading can be scheduled."
                action={null}
              />
            </div>
          ) : (
            <DataTable
              columns={columns}
              rows={semesters}
              rowKey={(term) => term.semester_id}
              caption="Academic terms"
              renderMobileCard={(term) => (
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-[var(--text-primary)]">
                        {term.academic_year} · {term.term}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {term.start_date} → {term.end_date}
                      </p>
                    </div>
                    <StatusBadge
                      status={term.is_active ? "active" : "closed"}
                      label={term.is_active ? "Active" : "Closed"}
                    />
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    Add/drop deadline: {term.add_drop_deadline || "—"}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      className="ui-btn ui-btn-secondary ui-btn-sm"
                      onClick={() => setEditing({ ...term })}
                    >
                      Edit
                    </button>
                    {term.is_active ? (
                      <button
                        type="button"
                        className="ui-btn ui-btn-secondary ui-btn-sm"
                        onClick={() => setTermStatus(term, "close")}
                      >
                        Close
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="ui-btn ui-btn-primary ui-btn-sm"
                        onClick={() => setTermStatus(term, "activate")}
                      >
                        Activate
                      </button>
                    )}
                  </div>
                </div>
              )}
            />
          )}

          <p className="mt-2 text-xs text-[var(--text-muted)]">
            Deleting a term is not supported by the API — close it instead so historical records
            stay intact.
          </p>
        </section>
      </div>
    </DashboardChildPageTemplate>
  );
};

export default ManageSemestersAdmin;
