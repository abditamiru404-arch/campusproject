import { useEffect, useState } from "react";
import api from "../../api/axios";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import { useToast } from "../../context/ToastContext";
import { useConfirm } from "../../context/ConfirmContext";
import { Building2, PlusCircle, Edit, Delete } from "lucide-react";
import { getApiErrorMessage } from "../../utils/apiError.js";
import { getUserRole } from "../../utils/auth.js";
import { isAdminRole } from "../../utils/roles.js";

const ManageDepartmentsAdmin = () => {
  const canManageDepartments = isAdminRole(getUserRole());
  const [departments, setDepartments] = useState([]);
  const [colleges, setColleges] = useState([]);
  const [faculties, setFaculties] = useState([]);
  const [filterCollegeId, setFilterCollegeId] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    department_id: "",
    department_code: "",
    department_name: "",
    college_id: "",
    head_faculty_id: "",
  });

  const { showToast } = useToast();
  const { showConfirm } = useConfirm();

  const loadDepartments = async (collegeId = filterCollegeId) => {
    setLoading(true);
    try {
      const url = collegeId ? `/api/departments?college_id=${encodeURIComponent(collegeId)}` : "/api/departments";
      const res = await api.get(url);
      setDepartments(res.data?.data || []);
    } catch {
      showToast("Failed to load departments", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const init = async () => {
      try {
        const [colRes, facRes] = await Promise.all([
          api.get("/api/colleges").catch(() => ({ data: { data: [] } })),
          api.get("/api/faculties").catch(() => ({ data: [] })),
        ]);
        setColleges(colRes.data?.data || []);
        setFaculties(Array.isArray(facRes.data) ? facRes.data : facRes.data?.data || []);
      } catch (error) {
        // The department list still loads; the college dropdown may be empty.
        showToast(getApiErrorMessage(error, "Some lookup lists could not be loaded."), "error");
      }
      loadDepartments("");
    };
    init();
  }, []);

  const handleFilterChange = (nextCollegeId) => {
    setFilterCollegeId(nextCollegeId);
    loadDepartments(nextCollegeId);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/api/departments", {
        ...form,
        college_id: form.college_id || null,
        head_faculty_id: form.head_faculty_id || null,
      });
      showToast("Department created successfully");
      setForm({ department_id: "", department_code: "", department_name: "", college_id: "", head_faculty_id: "" });
      loadDepartments(filterCollegeId);
    } catch (err) {
      showToast(getApiErrorMessage(err, "Failed to create department"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const [updateModal, setUpdateModal] = useState({
    isOpen: false,
    deptId: null,
    data: { department_name: "", college_id: "", head_faculty_id: "" }
  });

  const openUpdateModal = (dept) => {
    setUpdateModal({
      isOpen: true,
      deptId: dept.department_id,
      data: {
        department_name: dept.department_name,
        college_id: dept.college_id || "",
        head_faculty_id: dept.head_faculty_id || ""
      }
    });
  };

  const closeUpdateModal = () => {
    setUpdateModal({
      isOpen: false,
      deptId: null,
      data: { department_name: "", college_id: "", head_faculty_id: "" }
    });
  };

  const handleUpdate = async () => {
    const { isOpen, deptId, data } = updateModal;
    if (!isOpen || !deptId) return;

    setSubmitting(true);
    try {
      // Backend exposes PUT /api/departments/:id (there is no PATCH route).
      await api.put(`/api/departments/${deptId}`, {
        department_name: data.department_name || "",
        college_id: data.college_id || null,
        head_faculty_id: data.head_faculty_id || null,
      });
      showToast("Department updated successfully");
      closeUpdateModal();
      loadDepartments(filterCollegeId);
    } catch (err) {
      showToast(getApiErrorMessage(err, "Update failed"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (deptId) => {
    // Hook lifted to the component body (see useConfirm() above).
    showConfirm({
      title: "Delete Department",
      message: "Are you sure you want to delete this department?",
      onConfirm: async () => {
        try {
          await api.delete(`/api/departments/${deptId}`);
          showToast("Department deleted successfully");
          loadDepartments(filterCollegeId);
        } catch (err) {
          showToast(getApiErrorMessage(err, "Delete failed"), "error");
        }
      },
    });
  };

  return (
    <DashboardChildPageTemplate
      title="Academic Departments"
      desc={canManageDepartments
        ? "Create academic departments under colleges and assign department heads."
        : "View departments within your registrar scope."}
      width="max-w-5xl"
    >
      {canManageDepartments && (
      <form
        onSubmit={handleCreate}
        className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl p-6 mb-6 shadow-sm"
      >
        <h2 className="text-base font-semibold text-[var(--text-primary)] mb-4 flex items-center gap-2">
          <PlusCircle className="w-4 h-4 text-indigo-500" /> Add Department
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="dept-college" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              College
            </label>
            <select
              id="dept-college"
              value={form.college_id}
              onChange={(e) => setForm({ ...form, college_id: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            >
              <option value="">-- Select College --</option>
              {colleges.map((c) => (
                <option key={c.college_id} value={c.college_id}>
                  {c.college_name} ({c.college_id})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="dept-id" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Department ID
            </label>
            <input
              id="dept-id"
              type="text"
              required
              placeholder="ECE"
              value={form.department_id}
              onChange={(e) => setForm({ ...form, department_id: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            />
          </div>
          <div>
            <label htmlFor="dept-code" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Code
            </label>
            <input
              id="dept-code"
              type="text"
              placeholder="ECEg"
              value={form.department_code}
              onChange={(e) => setForm({ ...form, department_code: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="dept-name" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Department Name
            </label>
            <input
              id="dept-name"
              type="text"
              required
              placeholder="Electrical & Computer Engineering"
              value={form.department_name}
              onChange={(e) => setForm({ ...form, department_name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            />
          </div>
          <div>
            <label htmlFor="dept-head" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Department Head (Optional)
            </label>
            <select
              id="dept-head"
              value={form.head_faculty_id}
              onChange={(e) => setForm({ ...form, head_faculty_id: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            >
              <option value="">-- Unassigned --</option>
              {faculties.map((f) => (
                <option key={f.faculty_id} value={f.faculty_id}>
                  {f.name} ({f.faculty_id})
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium transition"
          >
            {submitting ? "Saving..." : "Create Department"}
          </button>
        </div>
      </form>
      )}

      {/* Cascading College Filter */}
      <div className="mb-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <label htmlFor="filter-college" className="text-xs font-medium text-[var(--text-muted)]">
            Filter by College:
          </label>
          <select
            id="filter-college"
            value={filterCollegeId}
            onChange={(e) => handleFilterChange(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-primary)] text-sm"
          >
            <option value="">All Colleges</option>
            {colleges.map((c) => (
              <option key={c.college_id} value={c.college_id}>
                {c.college_name} ({c.college_id})
              </option>
            ))}
          </select>
        </div>
        {filterCollegeId && (
          <button
            type="button"
            onClick={() => handleFilterChange("")}
            className="text-xs text-indigo-600 hover:underline"
          >
            Reset Filter
          </button>
        )}
      </div>

      <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">Loading departments...</div>
        ) : departments.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            No departments found for this selection.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--bg-secondary)] text-[var(--text-muted)] uppercase text-xs">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">College</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Department Head</th>
                  {canManageDepartments && <th className="px-4 py-3">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {departments.map((d) => (
                  <tr key={d.department_id} className="hover:bg-[var(--bg-secondary)]/50">
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-primary)]">
                      {d.department_id}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      {d.College ? `${d.College.college_code} — ${d.College.college_name}` : d.college_id || "Unassigned"}
                    </td>
                    <td className="px-4 py-3 font-medium text-[var(--text-primary)] flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-indigo-500" />
                      {d.department_name}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">
                      {d.DepartmentHead ? `${d.DepartmentHead.name} (${d.DepartmentHead.faculty_id})` : "Unassigned"}
                    </td>
                    {canManageDepartments && <td className="px-4 py-3 text-[var(--text-primary)] flex items-center gap-2">
                      <button
                        type="button"
                        className="ui-btn ui-btn-secondary ui-btn-sm"
                        onClick={() => openUpdateModal(d)}
                        aria-label={`Edit ${d.department_name}`}
                      >
                        <Edit size={13} aria-hidden="true" /> Edit
                      </button>
                      <button
                        type="button"
                        className="ui-btn ui-btn-secondary ui-btn-sm"
                        onClick={() => handleDelete(d.department_id)}
                        aria-label={`Delete ${d.department_name}`}
                      >
                        <Delete size={13} aria-hidden="true" /> Delete
                      </button>
                    </td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {canManageDepartments && updateModal.isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="presentation"
          onClick={closeUpdateModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-department-title"
            className="w-full max-w-md rounded-xl border border-[var(--border-color)] bg-[var(--surface-raised)] p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="edit-department-title" className="text-base font-bold text-[var(--text-primary)]">
              Edit department
            </h2>

            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="dept-name" className="ui-label">Department name</label>
                <input
                  id="dept-name"
                  className="ui-input"
                  value={updateModal.data.department_name}
                  onChange={(event) =>
                    setUpdateModal((previous) => ({
                      ...previous,
                      data: { ...previous.data, department_name: event.target.value },
                    }))
                  }
                />
              </div>
              <div>
                <label htmlFor="dept-college" className="ui-label">College</label>
                <select
                  id="dept-college"
                  className="ui-select"
                  value={updateModal.data.college_id || ""}
                  onChange={(event) =>
                    setUpdateModal((previous) => ({
                      ...previous,
                      data: { ...previous.data, college_id: event.target.value },
                    }))
                  }
                >
                  <option value="">Unassigned</option>
                  {colleges.map((college) => (
                    <option key={college.college_id} value={college.college_id}>
                      {college.college_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="dept-head" className="ui-label">Head (faculty ID)</label>
                <input
                  id="dept-head"
                  className="ui-input"
                  placeholder="Leave blank to unassign"
                  value={updateModal.data.head_faculty_id}
                  onChange={(event) =>
                    setUpdateModal((previous) => ({
                      ...previous,
                      data: { ...previous.data, head_faculty_id: event.target.value },
                    }))
                  }
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="ui-btn ui-btn-secondary" onClick={closeUpdateModal}>
                Cancel
              </button>
              <button
                type="button"
                className="ui-btn ui-btn-primary"
                onClick={handleUpdate}
                disabled={submitting}
              >
                {submitting ? "Saving…" : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardChildPageTemplate>
  );
};

export default ManageDepartmentsAdmin;
