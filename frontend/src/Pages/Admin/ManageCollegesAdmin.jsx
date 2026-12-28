import { useEffect, useState } from "react";
import api from "../../api/axios";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import { useToast } from "../../context/ToastContext";
import { useConfirm } from "../../context/ConfirmContext";
import { Landmark, PlusCircle, Edit, Delete } from "lucide-react";
import { getApiErrorMessage } from "../../utils/apiError.js";

const ManageCollegesAdmin = () => {
  const [colleges, setColleges] = useState([]);
  const [faculties, setFaculties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    college_id: "",
    college_code: "",
    college_name: "",
    dean_faculty_id: "",
  });

  const { showToast } = useToast();
  const { showConfirm } = useConfirm();

  const loadData = async () => {
    setLoading(true);
    try {
      const [colRes, facRes] = await Promise.all([
        api.get("/api/colleges"),
        api.get("/api/faculties").catch(() => ({ data: [] })),
      ]);
      setColleges(colRes.data?.data || []);
      setFaculties(Array.isArray(facRes.data) ? facRes.data : facRes.data?.data || []);
    } catch {
      showToast("Failed to load colleges", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/api/colleges", {
        ...form,
        dean_faculty_id: form.dean_faculty_id || null,
      });
      showToast("College created successfully");
      setForm({ college_id: "", college_code: "", college_name: "", dean_faculty_id: "" });
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, "Failed to create college"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const [updateModal, setUpdateModal] = useState({
    isOpen: false,
    collegeId: null,
    data: { college_name: "", college_code: "", dean_faculty_id: "" }
  });

  const openUpdateModal = (college) => {
    setUpdateModal({
      isOpen: true,
      collegeId: college.college_id,
      data: {
        college_name: college.college_name,
        college_code: college.college_code || "",
        dean_faculty_id: college.dean_faculty_id || ""
      }
    });
  };

  const closeUpdateModal = () => {
    setUpdateModal({
      isOpen: false,
      collegeId: null,
      data: { college_name: "", college_code: "", dean_faculty_id: "" }
    });
  };

  const handleUpdate = async () => {
    const { isOpen, collegeId, data } = updateModal;
    if (!isOpen || !collegeId) return;

    setSubmitting(true);
    try {
      // Backend exposes PUT /api/colleges/:id (there is no PATCH route).
      await api.put(`/api/colleges/${collegeId}`, {
        college_name: data.college_name || "",
        college_code: data.college_code || "",
        dean_faculty_id: data.dean_faculty_id || null,
      });
      showToast("College updated successfully");
      closeUpdateModal();
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, "Update failed"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (collegeId) => {
    // NOTE: `showConfirm` must come from the component body — calling a hook
    // inside an event handler throws "Invalid hook call" at runtime.
    showConfirm({
      title: "Delete College",
      message: "Are you sure you want to delete this college?",
      onConfirm: async () => {
        try {
          await api.delete(`/api/colleges/${collegeId}`);
          showToast("College deleted successfully");
          loadData();
        } catch (err) {
          showToast(getApiErrorMessage(err, "Delete failed"), "error");
        }
      },
    });
  };

  return (
    <DashboardChildPageTemplate
      title="University Colleges"
      desc="Manage university colleges, assign deans, and organize academic departments."
      width="max-w-5xl"
    >
      <form
        onSubmit={handleCreate}
        className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl p-6 mb-6 shadow-sm"
      >
        <h2 className="text-base font-semibold text-[var(--text-primary)] mb-4 flex items-center gap-2">
          <PlusCircle className="w-4 h-4 text-indigo-500" /> Add College
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label htmlFor="col-id" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              College ID
            </label>
            <input
              id="col-id"
              type="text"
              required
              placeholder="HIT"
              value={form.college_id}
              onChange={(e) => setForm({ ...form, college_id: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            />
          </div>
          <div>
            <label htmlFor="col-code" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Code
            </label>
            <input
              id="col-code"
              type="text"
              placeholder="HIT"
              value={form.college_code}
              onChange={(e) => setForm({ ...form, college_code: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            />
          </div>
          <div>
            <label htmlFor="col-name" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              College Name
            </label>
            <input
              id="col-name"
              type="text"
              required
              placeholder="Haramaya Institute of Technology"
              value={form.college_name}
              onChange={(e) => setForm({ ...form, college_name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            />
          </div>
          <div>
            <label htmlFor="col-dean" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Dean (Optional)
            </label>
            <select
              id="col-dean"
              value={form.dean_faculty_id}
              onChange={(e) => setForm({ ...form, dean_faculty_id: e.target.value })}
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
            {submitting ? "Saving..." : "Create College"}
          </button>
        </div>
      </form>

      <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">Loading colleges...</div>
        ) : colleges.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            No colleges configured yet. Create your first college above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--bg-secondary)] text-[var(--text-muted)] uppercase text-xs">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">College Name</th>
                  <th className="px-4 py-3">Dean</th>
                  <th className="px-4 py-3">Departments</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {colleges.map((c) => (
                  <tr key={c.college_id} className="hover:bg-[var(--bg-secondary)]/50">
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-primary)]">{c.college_id}</td>
                    <td className="px-4 py-3 font-medium text-[var(--text-primary)] flex items-center gap-2">
                      <Landmark className="w-4 h-4 text-indigo-500" />
                      {c.college_name}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">
                      {c.Dean ? `${c.Dean.name} (${c.Dean.faculty_id})` : "Unassigned"}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">
                      {c.Departments?.length || 0}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-primary)] flex items-center gap-2">
                      <button
                        type="button"
                        className="ui-btn ui-btn-secondary ui-btn-sm"
                        onClick={() => openUpdateModal(c)}
                        aria-label={`Edit ${c.college_name}`}
                      >
                        <Edit size={13} aria-hidden="true" /> Edit
                      </button>
                      <button
                        type="button"
                        className="ui-btn ui-btn-secondary ui-btn-sm"
                        onClick={() => handleDelete(c.college_id)}
                        aria-label={`Delete ${c.college_name}`}
                      >
                        <Delete size={13} aria-hidden="true" /> Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {updateModal.isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="presentation"
          onClick={closeUpdateModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-college-title"
            className="w-full max-w-md rounded-xl border border-[var(--border-color)] bg-[var(--surface-raised)] p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="edit-college-title" className="text-base font-bold text-[var(--text-primary)]">
              Edit college
            </h2>

            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="college-name" className="ui-label">College name</label>
                <input
                  id="college-name"
                  className="ui-input"
                  value={updateModal.data.college_name}
                  onChange={(event) =>
                    setUpdateModal((previous) => ({
                      ...previous,
                      data: { ...previous.data, college_name: event.target.value },
                    }))
                  }
                />
              </div>
              <div>
                <label htmlFor="college-code" className="ui-label">College code</label>
                <input
                  id="college-code"
                  className="ui-input"
                  value={updateModal.data.college_code}
                  onChange={(event) =>
                    setUpdateModal((previous) => ({
                      ...previous,
                      data: { ...previous.data, college_code: event.target.value },
                    }))
                  }
                />
              </div>
              <div>
                <label htmlFor="college-dean" className="ui-label">Dean (faculty ID)</label>
                <input
                  id="college-dean"
                  className="ui-input"
                  placeholder="Leave blank to unassign"
                  value={updateModal.data.dean_faculty_id}
                  onChange={(event) =>
                    setUpdateModal((previous) => ({
                      ...previous,
                      data: { ...previous.data, dean_faculty_id: event.target.value },
                    }))
                  }
                />
                <p className="ui-help">Dean appointment is also subject to scope checks on the server.</p>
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

export default ManageCollegesAdmin;
