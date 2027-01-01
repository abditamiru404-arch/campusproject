import { useEffect, useState } from "react";
import api from "../../api/axios";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import { useToast } from "../../context/ToastContext";
import { useConfirm } from "../../context/ConfirmContext";
import { ShieldCheck, UserPlus, Edit } from "lucide-react";
import { getApiErrorMessage } from "../../utils/apiError.js";

const ManageUsersAdmin = () => {
  const [users, setUsers] = useState([]);
  const [colleges, setColleges] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    username: "",
    password: "",
    role_name: "Registrar",
    full_name: "",
    email: "",
    phone: "",
    scope_type: "COLLEGE",
    college_id: "",
    department_id: "",
    course_id: "",
  });

  const { showToast } = useToast();
  const { showConfirm } = useConfirm();

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await api.get("/api/admin/users");
      setUsers(res.data?.data || []);
    } catch {
      showToast("Failed to load users", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const init = async () => {
      try {
        const colRes = await api.get("/api/colleges");
        setColleges(colRes.data?.data || []);
      } catch (error) {
        showToast(getApiErrorMessage(error, "The college list could not be loaded."), "error");
      }
      loadUsers();
    };
    init();
  }, []);

  // Cascading College -> Department lookup
  useEffect(() => {
    if (!form.college_id) {
      setDepartments([]);
      setForm((prev) => ({ ...prev, department_id: "" }));
      return;
    }
    api
      .get(`/api/departments?college_id=${encodeURIComponent(form.college_id)}`)
      .then((res) => setDepartments(res.data?.data || []))
      .catch(() => setDepartments([]));
  }, [form.college_id]);

  const handleProvision = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/api/admin/users", {
        ...form,
        college_id: form.role_name === "Registrar" && form.scope_type === "CENTRAL" ? null : form.college_id || null,
        department_id: form.department_id || null,
      });
      showToast(`Provisioned ${form.username} (${form.role_name})`);
      setForm({
        username: "",
        password: "",
        role_name: "Registrar",
        full_name: "",
        email: "",
        phone: "",
        scope_type: "COLLEGE",
        college_id: "",
        department_id: "",
        course_id: "",
      });
      loadUsers();
    } catch (err) {
      showToast(getApiErrorMessage(err, "Failed to provision user"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = (user) => {
    const nextStatus = user.status === "active" ? "inactive" : "active";
    showConfirm({
      title: nextStatus === "inactive" ? "Suspend User Account" : "Activate User Account",
      message: `Are you sure you want to set ${user.username} (${user.Role?.role_name}) to ${nextStatus}?`,
      onConfirm: async () => {
        try {
          await api.patch(`/api/admin/users/${user.user_id}/status`, { status: nextStatus });
          showToast(`${user.username} is now ${nextStatus}`);
          loadUsers();
        } catch (err) {
          showToast(getApiErrorMessage(err, "Failed to update user status"), "error");
        }
      },
    });
  };

  const [updateModal, setUpdateModal] = useState({
    isOpen: false,
    userId: null,
    data: { role_name: "", email: "", college_id: "", scope_type: "CENTRAL" }
  });

  const openUpdateModal = (user) => {
    setUpdateModal({
      isOpen: true,
      userId: user.user_id,
      data: {
        role_name: user.Role?.role_name || user.role_id || "",
        email: user.email || "",
        college_id: user.college_id || "",
        scope_type: user.scope_type || (user.college_id ? "COLLEGE" : "CENTRAL")
      }
    });
  };

  const closeUpdateModal = () => {
    setUpdateModal({
      isOpen: false,
      userId: null,
      data: { role_name: "", email: "", college_id: "", scope_type: "CENTRAL" }
    });
  };

  const handleUpdate = async () => {
    const { isOpen, userId, data } = updateModal;
    if (!isOpen || !userId) return;

    const isRegistrar = ["Registrar", "central_registrar", "college_registrar"].includes(data.role_name);
    if (isRegistrar && data.scope_type === "COLLEGE" && !data.college_id) {
      showToast("Select a college or choose Central scope", "error");
      return;
    }

    setSubmitting(true);
    try {
      await api.patch(`/api/admin/users/${userId}`, {
        ...(data.email ? { email: data.email } : {}),
        ...(isRegistrar
          ? {
              scope_type: data.scope_type,
              college_id: data.scope_type === "CENTRAL" ? null : data.college_id,
            }
          : {}),
      });
      showToast("User updated successfully");
      closeUpdateModal();
      loadUsers();
    } catch (err) {
      showToast(getApiErrorMessage(err, "Update failed"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  // NOTE: `DELETE /api/admin/users/:id` is not implemented by the backend
  // (`adminGovernanceRoutes.js` exposes overview, users, provision, patch and
  // audit-logs only). The old "Delete" control therefore always returned 404.
  // Account removal is intentionally not offered here; suspend instead.

  return (
    <DashboardChildPageTemplate
      title="Users, Roles & Scope Binding"
      desc="Provision institutional accounts, assign roles, and bind users to their authorized college or department."
      width="max-w-6xl"
    >
      <form
        onSubmit={handleProvision}
        className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl p-6 mb-6 shadow-sm"
      >
        <h2 className="text-base font-semibold text-[var(--text-primary)] mb-1 flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-indigo-500" /> Provision Governance / Staff Account
        </h2>
        <p className="text-xs text-[var(--text-muted)] mb-4">
          Student admissions and profiles are managed by College Registrars, not System Admin.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="u-role" className="block text-xs font-medium text-[var(--text-muted)] mb-1">Role</label>
            <select
              id="u-role"
              value={form.role_name}
              onChange={(e) => setForm({ ...form, role_name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
            >
              <option value="Registrar">Registrar (Central / College)</option>
              <option value="Faculty">Faculty / Department Staff</option>
              <option value="Admin">System Administrator</option>
            </select>
          </div>
          <div>
            <label htmlFor="u-username" className="block text-xs font-medium text-[var(--text-muted)] mb-1">Username / ID</label>
            <input
              id="u-username"
              type="text"
              required
              placeholder="e.g. STU_HIT_002"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label htmlFor="u-pass" className="block text-xs font-medium text-[var(--text-muted)] mb-1">Initial Password</label>
            <input
              id="u-pass"
              type="password"
              required
              minLength={6}
              placeholder="Min 6 characters"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label htmlFor="u-name" className="block text-xs font-medium text-[var(--text-muted)] mb-1">Full Name</label>
            <input
              id="u-name"
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label htmlFor="u-email" className="block text-xs font-medium text-[var(--text-muted)] mb-1">Email</label>
            <input
              id="u-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
            />
          </div>

          {form.role_name === "Registrar" && (
            <div>
              <label htmlFor="u-scope" className="block text-xs font-medium text-[var(--text-muted)] mb-1">Registrar Scope</label>
              <select
                id="u-scope"
                value={form.scope_type}
                onChange={(e) => setForm({ ...form, scope_type: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
              >
                <option value="COLLEGE">College Registrar (Single College)</option>
                <option value="CENTRAL">Central Registrar (University-Wide)</option>
              </select>
            </div>
          )}

          {(form.role_name !== "Admin" && !(form.role_name === "Registrar" && form.scope_type === "CENTRAL")) && (
            <div>
              <label htmlFor="u-college" className="block text-xs font-medium text-[var(--text-muted)] mb-1">College</label>
              <select
                id="u-college"
                value={form.college_id}
                onChange={(e) => setForm({ ...form, college_id: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
              >
                <option value="">-- Select College --</option>
                {colleges.map((c) => (
                  <option key={c.college_id} value={c.college_id}>
                    {c.college_name} ({c.college_id})
                  </option>
                ))}
              </select>
            </div>
          )}

          {form.role_name === "Faculty" && (
            <div>
              <label htmlFor="u-dept" className="block text-xs font-medium text-[var(--text-muted)] mb-1">Department</label>
              <select
                id="u-dept"
                value={form.department_id}
                disabled={!form.college_id}
                onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] disabled:opacity-50 text-sm text-[var(--text-primary)]"
              >
                <option value="">{form.college_id ? "-- Select Department --" : "Select a College first"}</option>
                {departments.map((d) => (
                  <option key={d.department_id} value={d.department_id}>
                    {d.department_name} ({d.department_id})
                  </option>
                ))}
              </select>
            </div>
          )}

          {(form.role_name === "Faculty" || form.role_name === "Admin") && (
            <div>
              <label htmlFor="u-course" className="block text-xs font-medium text-[var(--text-muted)] mb-1">Course ID</label>
              <input
                id="u-course"
                required
                value={form.course_id}
                onChange={(e) => setForm({ ...form, course_id: e.target.value })}
                placeholder="e.g. ECEG"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
              />
              <p className="mt-1 text-xs text-[var(--text-muted)]">Must belong to the selected department when one is selected.</p>
            </div>
          )}
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium transition"
          >
            {submitting ? "Provisioning..." : "Provision User"}
          </button>
        </div>
      </form>

      <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">Loading users...</div>
        ) : users.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">No user accounts found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--bg-secondary)] text-[var(--text-muted)] uppercase text-xs">
                <tr>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {users.map((u) => (
                  <tr key={u.user_id} className="hover:bg-[var(--bg-secondary)]/50">
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-primary)]">{u.username}</td>
                    <td className="px-4 py-3 text-[var(--text-primary)] flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-indigo-500" />
                      {u.Role?.role_name || u.role_id}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          u.status === "active"
                            ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300"
                            : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300"
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(u)}
                        className="px-3 py-1 rounded-md text-xs font-medium border border-[var(--border-color)] hover:bg-[var(--bg-secondary)]"
                      >
                        {u.status === "active" ? "Suspend" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openUpdateModal(u)}
                        className="ui-btn ui-btn-secondary ui-btn-sm mr-1"
                      >
                        <Edit size={13} aria-hidden="true" /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit modal — `openUpdateModal` already set this state but nothing
          rendered it, so the Edit button appeared to do nothing. */}
      {updateModal.isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={closeUpdateModal}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-user-title"
            className="w-full max-w-md rounded-xl border border-[var(--border-color)] bg-[var(--surface-raised)] p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="edit-user-title" className="text-base font-bold text-[var(--text-primary)]">
              Edit user
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Only the fields supported by <code>PATCH /api/admin/users/:id</code> are editable.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="edit-email" className="ui-label">Email</label>
                <input
                  id="edit-email"
                  type="email"
                  className="ui-input"
                  value={updateModal.data.email}
                  onChange={(event) =>
                    setUpdateModal((previous) => ({
                      ...previous,
                      data: { ...previous.data, email: event.target.value },
                    }))
                  }
                />
              </div>

              <div>
                <label htmlFor="edit-role" className="ui-label">Role</label>
                <input
                  id="edit-role"
                  className="ui-input"
                  value={updateModal.data.role_name}
                  readOnly
                  aria-readonly="true"
                />
                <p className="ui-help">Roles are fixed after provisioning so the user keeps a valid role profile.</p>
              </div>

              {["Registrar", "central_registrar", "college_registrar"].includes(updateModal.data.role_name) && (
                <>
                  <div>
                    <label htmlFor="edit-scope" className="ui-label">Registrar scope</label>
                    <select
                      id="edit-scope"
                      className="ui-select"
                      value={updateModal.data.scope_type || "CENTRAL"}
                      onChange={(event) =>
                        setUpdateModal((previous) => ({
                          ...previous,
                          data: {
                            ...previous.data,
                            scope_type: event.target.value,
                            college_id: event.target.value === "CENTRAL" ? "" : previous.data.college_id,
                          },
                        }))
                      }
                    >
                      <option value="COLLEGE">College Registrar</option>
                      <option value="CENTRAL">Central Registrar (university-wide)</option>
                    </select>
                  </div>
                  {updateModal.data.scope_type === "COLLEGE" && (
                    <div>
                      <label htmlFor="edit-college" className="ui-label">College</label>
                      <select
                        id="edit-college"
                        className="ui-select"
                        value={updateModal.data.college_id || ""}
                        onChange={(event) =>
                          setUpdateModal((previous) => ({
                            ...previous,
                            data: { ...previous.data, college_id: event.target.value },
                          }))
                        }
                      >
                        <option value="">-- Select College --</option>
                        {colleges.map((college) => (
                          <option key={college.college_id} value={college.college_id}>
                            {college.college_name}
                          </option>
                        ))}
                      </select>
                      <p className="ui-help">Choose Central scope to remove a college restriction.</p>
                    </div>
                  )}
                </>
              )}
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

export default ManageUsersAdmin;
