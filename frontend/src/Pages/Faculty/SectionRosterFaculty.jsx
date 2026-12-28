import { useEffect, useMemo, useState } from "react";
import api from "../../api/axios";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import { useToast } from "../../context/ToastContext";
import { Download, Printer, Search, Users } from "lucide-react";
import { getApiErrorMessage } from "../../utils/apiError.js";

const SectionRosterFaculty = () => {
  const [sections, setSections] = useState([]);
  const [selectedSectionId, setSelectedSectionId] = useState("");
  const [roster, setRoster] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  const { showToast } = useToast();

  useEffect(() => {
    const loadSections = async () => {
      try {
        const res = await api.get("/api/sections");
        const list = res.data?.data || [];
        setSections(list);
        if (list.length > 0) setSelectedSectionId(String(list[0].section_id));
      } catch {
        showToast("Failed to load sections", "error");
      }
    };
    loadSections();
  }, []);

  useEffect(() => {
    if (!selectedSectionId) return;
    const loadRoster = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/api/sections/${selectedSectionId}/roster`);
        setRoster(res.data?.roster || []);
      } catch (err) {
        setRoster([]);
        showToast(getApiErrorMessage(err, "Unable to load section roster"), "error");
      } finally {
        setLoading(false);
      }
    };
    loadRoster();
  }, [selectedSectionId]);

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter(
      (r) =>
        r.Student?.name?.toLowerCase().includes(q) ||
        r.Student?.student_id?.toLowerCase().includes(q) ||
        r.Student?.email?.toLowerCase().includes(q)
    );
  }, [roster, search]);

  const exportCsv = () => {
    if (filteredRoster.length === 0) return;
    const headers = ["Student ID", "Name", "Email", "Academic Standing", "Enrollment Status"];
    const rows = filteredRoster.map((r) => [
      r.Student?.student_id || "",
      `"${r.Student?.name || ""}"`,
      r.Student?.email || "",
      r.Student?.academic_status || "Active",
      r.status,
    ]);
    const csv = [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `section_${selectedSectionId}_roster.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardChildPageTemplate
      title="Section Roster"
      desc="View enrolled students in your assigned course sections and export printable rosters."
      width="max-w-5xl"
    >
      <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl p-5 mb-6 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div className="flex-1 min-w-[220px]">
          <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">Course Section</label>
          <select
            value={selectedSectionId}
            onChange={(e) => setSelectedSectionId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
          >
            {sections.map((s) => (
              <option key={s.section_id} value={s.section_id}>
                {s.Subject?.subject_id} — {s.Subject?.subject_name} (Sec {s.section_code})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 pt-5">
          <button
            onClick={exportCsv}
            disabled={filteredRoster.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-color)] text-[var(--text-primary)] text-xs font-medium hover:bg-[var(--bg-secondary)]"
          >
            <Printer className="w-4 h-4" /> Print
          </button>
        </div>
      </div>

      <div className="relative mb-4">
        <Search className="w-4 h-4 absolute left-3.5 top-3 text-[var(--text-muted)]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter students by ID, name, or email..."
          className="w-full pl-10 pr-4 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-primary)] text-sm"
        />
      </div>

      <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">Loading roster...</div>
        ) : filteredRoster.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)] flex flex-col items-center gap-2">
            <Users className="w-6 h-6 opacity-50" />
            <span>No students enrolled in this section yet.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--bg-secondary)] text-[var(--text-muted)] uppercase text-xs">
                <tr>
                  <th className="px-4 py-3">Student ID</th>
                  <th className="px-4 py-3">Full Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Standing</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filteredRoster.map((item) => (
                  <tr key={item.enrollment_id} className="hover:bg-[var(--bg-secondary)]/50">
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-primary)]">
                      {item.Student?.student_id}
                    </td>
                    <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                      {item.Student?.name}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">{item.Student?.email}</td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">
                      {item.Student?.academic_status || "Active"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300">
                        {item.status}
                      </span>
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

export default SectionRosterFaculty;
