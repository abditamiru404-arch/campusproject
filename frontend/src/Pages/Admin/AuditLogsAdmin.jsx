import { useEffect, useState } from "react";
import api from "../../api/axios";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import { ShieldAlert } from "lucide-react";

const AuditLogsAdmin = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadLogs = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/api/admin/audit-logs");
      setLogs(res.data?.data || []);
    } catch {
      setError("Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  return (
    <DashboardChildPageTemplate
      title="System Governance Audit Logs"
      desc="Immutable trail of administrative provisioning, role changes, and status updates."
      width="max-w-6xl"
    >
      <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">Loading audit logs...</div>
        ) : error ? (
          <div role="alert" className="p-6 text-sm text-red-600 flex justify-between">
            <span>{error}</span>
            <button onClick={loadLogs} className="underline text-xs">Retry</button>
          </div>
        ) : logs.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--text-muted)] flex flex-col items-center gap-2">
            <ShieldAlert className="w-6 h-6 opacity-50" />
            <span>No governance audit events recorded yet.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--bg-secondary)] text-[var(--text-muted)] uppercase text-xs">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {logs.map((log) => (
                  <tr key={log.log_id}>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-primary)]">
                      {log.target_entity} #{log.target_id}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{log.details}</td>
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

export default AuditLogsAdmin;
