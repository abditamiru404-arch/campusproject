import React, { useEffect, useState } from "react";
import PanelTemplateDashboard from "../../ui/Templates/PanelTemplateDashboard";
import DashboardKpiCard from "../../ui/Cards/DashboardKpiCard";
import ActionContainerDashboard from "../../ui/Templates/ActionContainerDashboard";
import ActionButtonDashboard from "../../ui/Buttons/ActionButtonDashboard";
import DashContentPanelDashboard from "../../ui/Templates/DashContentPanelDashboard";
import api from "../../api/axios";
import { Landmark, Building2, CalendarDays, Users, ShieldCheck } from "lucide-react";
import { useOutletContext, Link } from "react-router-dom";
import InstitutionalHierarchyTree from "../../Components/InstitutionalHierarchyTree";
import { getApiErrorMessage } from "../../utils/apiError.js";

const AdminPanelDashboard = () => {
  const { username } = useOutletContext();
  const [summary, setSummary] = useState(null);
  const [recentLogs, setRecentLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOverview = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/api/admin/overview");
      setSummary(res.data?.summary || null);
      setRecentLogs(res.data?.recentLogs || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to load system governance overview."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const activeTermLabel = summary?.active_semester
    ? `${summary.active_semester.academic_year} (${summary.active_semester.term})`
    : "None Set";

  return (
    <PanelTemplateDashboard username={username}>
      {/* Governance Header Banner */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-5 py-3.5 shadow-sm">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Haramaya University · Central Governance
          </p>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            System Administration & Institutional Structure
          </h2>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
          <ShieldCheck className="w-3.5 h-3.5" /> University-Wide Scope
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 p-3.5 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm flex items-center justify-between"
        >
          <span>{error}</span>
          <button type="button" onClick={loadOverview} className="underline text-xs font-semibold">
            Retry
          </button>
        </div>
      )}

      {/* INSTITUTIONAL GOVERNANCE KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-2">
        <DashboardKpiCard
          title="Colleges"
          value={loading ? "..." : String(summary?.colleges_count ?? 0)}
          desc="University colleges"
          icon={Landmark}
          color="blue"
          to="ManageCollegesAdmin"
        />
        <DashboardKpiCard
          title="Departments"
          value={loading ? "..." : String(summary?.departments_count ?? 0)}
          desc="Academic departments"
          icon={Building2}
          color="green"
          to="ManageDepartmentsAdmin"
        />
        <DashboardKpiCard
          title="Active Term"
          value={loading ? "..." : activeTermLabel}
          desc="University academic term"
          icon={CalendarDays}
          color="purple"
          to="ManageSemestersAdmin"
        />
        <DashboardKpiCard
          title="Users & Roles"
          value={loading ? "..." : String(summary?.users_count ?? 0)}
          desc="Provisioned accounts"
          icon={Users}
          color="amber"
          to="ManageUsersAdmin"
        />
      </div>

      <DashContentPanelDashboard>
        <ActionContainerDashboard title="Institutional Structure">
          <Link to="ManageCollegesAdmin">
            <ActionButtonDashboard title="Manage Colleges" />
          </Link>
          <Link to="ManageDepartmentsAdmin">
            <ActionButtonDashboard title="Manage Departments" />
          </Link>
          <Link to="ManageSemestersAdmin">
            <ActionButtonDashboard title="Academic Terms & Rules" />
          </Link>
        </ActionContainerDashboard>

        <ActionContainerDashboard title="Governance & Access">
          <Link to="ManageUsersAdmin">
            <ActionButtonDashboard title="Users, Roles & Scopes" />
          </Link>
          <Link to="AuditLogsAdmin">
            <ActionButtonDashboard title="System Audit Logs" />
          </Link>
          <Link to="ManageProfileAdmin">
            <ActionButtonDashboard title="Admin Profile" />
          </Link>
        </ActionContainerDashboard>
      </DashContentPanelDashboard>

      {/* Live University -> College -> Registrar -> Department -> Sections Hierarchy */}
      <div className="mt-4">
        <InstitutionalHierarchyTree />
      </div>

      {/* Recent Audit Activity */}
      <div className="mt-4 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-sm">
        <div className="px-5 py-3 bg-[var(--bg-secondary)] border-b border-[var(--border-color)] flex items-center justify-between">
          <span className="text-sm font-semibold text-[var(--text-primary)]">Recent Governance Activity</span>
          <Link to="AuditLogsAdmin" className="text-xs font-medium text-indigo-600 hover:underline">
            View All Logs
          </Link>
        </div>
        {recentLogs.length === 0 ? (
          <div className="p-5 text-xs text-[var(--text-muted)]">No recent governance events recorded.</div>
        ) : (
          <ul className="divide-y divide-[var(--border-color)] text-xs">
            {recentLogs.map((log) => (
              <li key={log.log_id} className="px-5 py-2.5 flex items-center justify-between gap-4">
                <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">{log.action}</span>
                <span className="text-[var(--text-primary)] flex-1 truncate">{log.details}</span>
                <span className="text-[var(--text-muted)] shrink-0">
                  {new Date(log.createdAt).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </PanelTemplateDashboard>
  );
};

export default AdminPanelDashboard;
