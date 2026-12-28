import { useEffect, useState } from "react";
import api from "../../api/axios";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import { useToast } from "../../context/ToastContext";
import { Layers, PlusCircle, Edit, Delete } from "lucide-react";
import { getApiErrorMessage } from "../../utils/apiError.js";

const ManageSectionsAdmin = () => {
  const [sections, setSections] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [faculties, setFaculties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    section_code: "A",
    subject_id: "",
    semester_id: "",
    faculty_id: "",
    room: "",
    schedule_summary: "",
    capacity: 50,
  });

  const { showToast } = useToast();

  const loadAll = async () => {
    setLoading(true);
    try {
      const [secRes, semRes, subRes, facRes] = await Promise.all([
        api.get("/api/sections"),
        api.get("/api/semesters"),
        api.get("/api/subjects").catch(() => ({ data: [] })),
        api.get("/api/faculties").catch(() => ({ data: [] })),
      ]);

      setSections(secRes.data?.data || []);
      setSemesters(semRes.data?.data || []);
      setSubjects(
        Array.isArray(subRes.data)
          ? subRes.data
          : subRes.data?.subjects || subRes.data?.data || []
      );
      setFaculties(Array.isArray(facRes.data) ? facRes.data : facRes.data?.data || []);
    } catch {
      showToast("Failed to load sections data", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/api/sections", form);
      showToast("Course section created successfully");
      setForm({ ...form, room: "", schedule_summary: "" });
      loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, "Failed to create section"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardChildPageTemplate
      title="Course Sections & Schedules"
      desc="Open course sections for an academic semester, assign instructors, and set seat capacities."
      width="max-w-6xl"
    >
      <form
        onSubmit={handleCreate}
        className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl p-6 mb-6 shadow-sm"
      >
        <h2 className="text-base font-semibold text-[var(--text-primary)] mb-4 flex items-center gap-2">
          <PlusCircle className="w-4 h-4 text-indigo-500" /> Open New Course Section
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="sec-sem" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Semester
            </label>
            <select
              id="sec-sem"
              required
              value={form.semester_id}
              onChange={(e) => setForm({ ...form, semester_id: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            >
              <option value="">-- Select Semester --</option>
              {semesters.map((s) => (
                <option key={s.semester_id} value={s.semester_id}>
                  {s.academic_year} ({s.term}) {s.is_active ? "★ Active" : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sec-sub" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Subject / Course
            </label>
            <select
              id="sec-sub"
              required
              value={form.subject_id}
              onChange={(e) => setForm({ ...form, subject_id: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            >
              <option value="">-- Select Subject --</option>
              {subjects.map((sub) => (
                <option key={sub.subject_id} value={sub.subject_id}>
                  {sub.subject_id} — {sub.subject_name} ({sub.credit} Cr)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sec-fac" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Assigned Instructor
            </label>
            <select
              id="sec-fac"
              required
              value={form.faculty_id}
              onChange={(e) => setForm({ ...form, faculty_id: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            >
              <option value="">-- Select Faculty --</option>
              {faculties.map((f) => (
                <option key={f.faculty_id} value={f.faculty_id}>
                  {f.name} ({f.faculty_id})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sec-code" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Section Code
            </label>
            <input
              id="sec-code"
              type="text"
              required
              placeholder="A"
              value={form.section_code}
              onChange={(e) => setForm({ ...form, section_code: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            />
          </div>
          <div>
            <label htmlFor="sec-room" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Room / Lab
            </label>
            <input
              id="sec-room"
              type="text"
              placeholder="Block-12 Room 204"
              value={form.room}
              onChange={(e) => setForm({ ...form, room: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            />
          </div>
          <div>
            <label htmlFor="sec-cap" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Seat Capacity
            </label>
            <input
              id="sec-cap"
              type="number"
              min={1}
              max={500}
              required
              value={form.capacity}
              onChange={(e) => setForm({ ...form, capacity: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="sec-sched" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Schedule Summary
            </label>
            <input
              id="sec-sched"
              type="text"
              placeholder="Mon / Wed 08:30 - 10:00"
              value={form.schedule_summary}
              onChange={(e) => setForm({ ...form, schedule_summary: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium transition"
            >
              {submitting ? "Creating..." : "Create Section"}
            </button>
          </div>
        </div>
      </form>

      <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">Loading sections...</div>
        ) : sections.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            No course sections opened yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--bg-secondary)] text-[var(--text-muted)] uppercase text-xs">
                <tr>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Section</th>
                  <th className="px-4 py-3">Semester</th>
                  <th className="px-4 py-3">Instructor</th>
                  <th className="px-4 py-3">Schedule / Room</th>
                  <th className="px-4 py-3">Capacity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {sections.map((s) => (
                  <tr key={s.section_id} className="hover:bg-[var(--bg-secondary)]/50">
                    <td className="px-4 py-3 font-medium text-[var(--text-primary)] flex items-center gap-2">
                      <Layers className="w-4 h-4 text-indigo-500" />
                      {s.Subject?.subject_id} — {s.Subject?.subject_name}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-primary)] font-semibold">{s.section_code}</td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">
                      {s.Semester?.academic_year} ({s.Semester?.term})
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">{s.Faculty?.name}</td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      {s.schedule_summary || "TBA"} {s.room ? `• ${s.room}` : ""}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-[var(--text-primary)]">
                      {s.enrolled_count} / {s.capacity}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-primary)] flex items-center gap-2">
                      <Edit className="w-4 h-4 text-indigo-500 hover:text-indigo-600" />
                      <Delete className="w-4 h-4 text-red-500 hover:text-red-600" />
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

export default ManageSectionsAdmin;
