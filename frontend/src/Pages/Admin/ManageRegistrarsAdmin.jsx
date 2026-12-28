import { useEffect, useState } from "react";
import api from "../../api/axios";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import { useToast } from "../../context/ToastContext";
import { useConfirm } from "../../context/ConfirmContext";
import { Users, UserPlus, ShieldCheck, PlusCircle, Landmark } from "lucide-react";
import { getApiErrorMessage } from "../../utils/apiError.js";

const ManageRegistrarsAdmin = () => {
  const [registrars, setRegistrars] = useState([]);
  const [colleges, setColleges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);

  const [form, setForm] = useState({
    registrar_id: "",
    username: "",
    password: "",
    scope_type: "COLLEGE",
    college_id: "",
    full_name: "",
    email: "",
    phone: "",
  });

  const { showToast } = useToast();
  const { showConfirm } = useConfirm();

  const loadRegistrars = async () => {
    setLoading(true);
    try {
      const res = await api.get("/api/registrars");
      setRegistrars(res.data?.data || []);
    } catch {
      showToast("Failed to load registrars", "error");
    } finally {
      setLoading(false);
    }
  };

  const loadColleges = async () => {
    try {
      const res = await api.get("/api/colleges");
      setColleges(res.data?.data || []);
    } catch (error) {
      setColleges([]);
      showToast(getApiErrorMessage(error, "The college list could not be loaded."), "error");
    }
  };

  useEffect(() => {
    loadRegistrars();
    loadColleges();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/api/registrars", {
        ...form,
        college_id: form.scope_type === "CENTRAL" ? null : form.college_id || null,
      });
      showToast(`Registrar ${form.registrar_id} created successfully`);
      setForm({
        registrar_id: "", username: "", password: "", scope_type: "COLLEGE",
        college_id: "", full_name: "", email: "", phone: "",
      });
      loadRegistrars();
    } catch (err) {
      showToast(getApiErrorMessage(err, "Failed to create registrar"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdate = async (registrarId) => {
    const r = registrars.find((x) => x.registrar_id === registrarId);
    if (!r) return;

    const updates = {
      full_name: window?.prompt("Full name", r.full_name) || r.full_name,
      email: window?.prompt("Email", r.email) || r.email,
      phone: window?.prompt("Phone", r.phone || "") || r.phone || null,
      scope_type: r.scope_type,
      college_id: r.college_id,
    };

    try {
      await api.patch(`/api/registrars/${registrarId}`, updates);
      showToast("Registrar updated successfully");
      loadRegistrars();
    } catch (err) {
      showToast(getApiErrorMessage(err, "Update failed"), "error");
    }
  };

  const handleToggleStatus = async (registrarId, currentStatus) => {
    const nextStatus = currentStatus === "active" ? "inactive" : "active";
    showConfirm({
      title: `Set Registrar to ${nextStatus}`,
      message: `Are you sure you want to ${nextStatus} this registrar account?`,
      onConfirm: async () => {
        setActionLoading(registrarId);
        try {
          await api.patch(`/api/registrars/${registrarId}/status`, { status: nextStatus });
          showToast(`Registrar is now ${nextStatus}`);
          loadRegistrars();
        } catch (err) {
          showToast(getApiErrorMessage(err, "Status update failed"), "error");
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  const isCentral = (r) => r.scope_type === "CENTRAL";

  return (
    <DashboardChildPageTemplate
      title="Registrar Management"
      desc="Create and manage Central and College Registrar accounts with scope control."
      width="max-w-6xl"
    >
      <form
        onSubmit={handleCreate}
        className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl p-6 mb-6 shadow-sm"
      >
        <h2 className="text-base font-semibold text-[var(--text-primary)] mb-4 flex items-center gap-2">
          <PlusCircle className="w-4 h-4 text-indigo-500" /> Add Registrar
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="reg-id" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Registrar ID
            </label>
            <input
              id="reg-id"
              type="text"
              required
              placeholder="REG001"
              value={form.registrar_id}
              onChange={(e) => setForm({ ...form, registrar_id: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            />
          </div>
          <div>
            <label htmlFor="reg-user" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Username
            </label>
            <input
              id="reg-user"
              type="text"
              required
              placeholder="registrar01"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            />
          </div>
          <div>
            <label htmlFor="reg-pass" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Password
            </label>
            <input
              id="reg-pass"
              type="password"
              required
              minLength="6"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">Scope Type</label>
            <select
              value={form.scope_type}
              onChange={(e) => setForm({ ...form, scope_type: e.target.value, college_id: e.target.value === "CENTRAL" ? "" : form.college_id })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            >
              <option value="COLLEGE">College Registrar</option>
              <option value="CENTRAL">Central Registrar</option>
            </select>
          </div>
          {form.scope_type === "COLLEGE" && (
            <div>
              <label htmlFor="reg-college" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Assigned College
              </label>
              <select
                id="reg-college"
                required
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
          )}
          <div>
            <label htmlFor="reg-name" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Full Name
            </label>
            <input
              id="reg-name"
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            />
          </div>
          <div>
            <label htmlFor="reg-email" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Email
            </label>
            <input
              id="reg-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium transition"
            >
              {submitting ? "Creating..." : "Create Registrar"}
            </button>
          </div>
        </div>
      </form>

      <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">Loading registrars...</div>
        ) : registrars.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            <Users className="w-6 h-6 opacity-50 mb-2" />
            <p>No registrar accounts found. Create your first registrar above.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--bg-secondary)] text-[var(--text-muted)] uppercase text-xs">
                <tr>
                  <th className="px-4 py-3">Registrar ID</th>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Full Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Scope</th>
                  <th className="px-4 py-3">College</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {registrars.map((r) => (
                  <tr key={r.registrar_id} className="hover:bg-[var(--bg-secondary)]/50">
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-primary)]">{r.registrar_id}</td>
                    <td className="px-4 py-3 text-[var(--text-primary)]">{r.User?.username || r.username}</td>
                    <td className="px-4 py-3 text-[var(--text-primary)]">{r.full_name}</td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">{r.User?.email || r.email}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          isCentral(r) ? "bg-blue-100 text-blue-800" : "bg-green-100 text-green-800"
                        }`}
                      >
                        {isCentral(r) ? "Central" : "College"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">
                      {r.College ? `${r.College.college_name} (${r.College.college_id})` : "University-wide"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          r.User?.status === "active" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
                        }`}
                      >
                        {r.User?.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-wrap gap-1 items-center justify-end">
                        <button
                          onClick={() => handleUpdate(r.registrar_id)}
                          disabled={actionLoading === r.registrar_id}
                          className="px-2.5 py-1 rounded-md text-xs font-medium border border-[var(--border-color)] hover:bg-[var(--bg-secondary)]"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleToggleStatus(r.registrar_id, r.User?.status)}
                          disabled={actionLoading === r.registrar_id}
                          className="px-2.5 py-1 rounded-md text-xs font-medium border border-[var(--border-color)] hover:bg-[var(--bg-secondary)]"
                        >
                          {r.User?.status === "active" ? "Suspend" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardChildPageTemplate>
  );
};

export default ManageRegistrarsAdmin;