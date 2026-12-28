import React, { useEffect, useState } from "react";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import DashboardChildPageCard from "../../ui/Cards/DashboardChildPageCard";
import { useNavigate } from "react-router-dom";
import api from "../../api/axios";
import EditButton from "../../ui/Buttons/EditButton";
import { useToast } from "../../context/ToastContext";
import { GitBranch, X, Trash2 } from "lucide-react";
import { getApiErrorMessage } from "../../utils/apiError.js";

const ManageSubjectsAdmin = () => {
  const [subjects, setSubjects] = useState([]); // store all subjects
  const [activeSemester, setActiveSemester] = useState(1); // currently selected semester
  const [prereqSubject, setPrereqSubject] = useState(null);
  const [prereqs, setPrereqs] = useState([]);
  const [selectedPrereqId, setSelectedPrereqId] = useState("");
  const [loadingPrereqs, setLoadingPrereqs] = useState(false);
  const navigate = useNavigate();
  const { showToast } = useToast();


  // Fetch all subjects from backend
  useEffect(() => {
    api
      .get("/api/subjects")
      .then((res) => {
        setSubjects(res.data.subjects);
      })
      .catch((err) => {
        console.error(
          "Error Fetching Subjects:",
          err.response?.data || err.message
        );
      });
  }, []);

  // Filter subjects based on selected semester
  const filteredSubjects = subjects.filter(
    (sub) => sub.semester === activeSemester
  );

  const openPrereqModal = async (subject) => {
    setPrereqSubject(subject);
    setSelectedPrereqId("");
    setLoadingPrereqs(true);
    try {
      const res = await api.get(`/api/subjects/${subject.subject_id}/prerequisites`);
      setPrereqs(res.data?.data || []);
    } catch {
      showToast("Failed to load prerequisites", "error");
    } finally {
      setLoadingPrereqs(false);
    }
  };

  const handleAddPrereq = async () => {
    if (!selectedPrereqId || !prereqSubject) return;
    try {
      await api.post(`/api/subjects/${prereqSubject.subject_id}/prerequisites`, {
        prerequisite_subject_id: selectedPrereqId,
      });
      showToast("Prerequisite added");
      setSelectedPrereqId("");
      openPrereqModal(prereqSubject);
    } catch (err) {
      showToast(getApiErrorMessage(err, "Failed to add prerequisite"), "error");
    }
  };

  const handleRemovePrereq = async (prereqId) => {
    if (!prereqSubject) return;
    try {
      await api.delete(`/api/subjects/${prereqSubject.subject_id}/prerequisites/${prereqId}`);
      showToast("Prerequisite removed");
      openPrereqModal(prereqSubject);
    } catch {
      showToast("Failed to remove prerequisite", "error");
    }
  };

  return (
    <DashboardChildPageTemplate
      title="Manage Subjects"
      desc="View and Edit Subject Details"
      width="max-w-7xl"
    >
      <DashboardChildPageCard>

        {/* ---------- Semester Tabs ---------- */}
        <div className="flex flex-wrap gap-3 mb-6">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
            <button
              key={sem}
              onClick={() => setActiveSemester(sem)}
              className={`px-4 py-2 rounded-lg border text-sm font-medium transition 
                ${
                  activeSemester === sem
                    ? "bg-black text-white dark:bg-white dark:text-black"
                    : "bg-[var(--bg-hover)] text-[var(--text-secondary)] border-[var(--border-light)]"
                }`}
            >
              Semester {sem}
            </button>
          ))}
        </div>

        {/* ---------- Subject Cards ---------- */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

          {filteredSubjects.length === 0 ? (
            <p className="text-[var(--text-muted)]">
              No subjects available for this semester.
            </p>
          ) : (
            filteredSubjects.map((subject) => (
              <div
                key={subject.subject_id}
                className="border border-[var(--border-light)] 
                           bg-[var(--card-bg)] 
                           rounded-xl p-5 shadow-sm 
                           hover:bg-[var(--bg-hover)] transition"
              >
                {/* Subject Title + Edit Button */}
                <div className="flex justify-between items-center mb-3">
                  <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                    {subject.subject_name}
                  </h3>

                  {/* Edit Button */}
                  <div
                    onClick={() =>
                      navigate(
                        `/admin/Dashboard/EditSubjectAdmin/${subject.subject_id}`
                      )
                    }
                    className="cursor-pointer"
                  >
                    <EditButton />
                  </div>
                </div>

                <hr className="mb-3 border-[var(--border-light)]" />

                {/* Subject Details */}
                <div className="text-sm space-y-2 text-[var(--text-secondary)]">
                  <div className="flex justify-between">
                    <span>Semester</span>
                    <span>Semester {subject.semester}</span>
                  </div>

                  <div className="flex justify-between">
                    <span>Lectures/Week</span>
                    <span>{subject.lecture_per_week}</span>
                  </div>

                  <div className="flex justify-between">
                    <span>Credit</span>
                    <span>{subject.credit}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openPrereqModal(subject)}
                  className="mt-4 w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-light)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition"
                >
                  <GitBranch className="w-3.5 h-3.5 text-indigo-500" />
                  Manage Prerequisites
                </button>
              </div>
            ))
          )}
        </div>
      </DashboardChildPageCard>

      {/* Prerequisites Modal */}
      {prereqSubject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="prereq-modal-title"
        >
          <div className="w-full max-w-md rounded-xl bg-[var(--card-bg)] border border-[var(--border-light)] p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 id="prereq-modal-title" className="text-base font-bold text-[var(--text-primary)]">
                Prerequisites: {prereqSubject.subject_name}
              </h2>
              <button
                type="button"
                onClick={() => setPrereqSubject(null)}
                aria-label="Close modal"
                className="p-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-2 mb-4">
              <select
                value={selectedPrereqId}
                onChange={(e) => setSelectedPrereqId(e.target.value)}
                aria-label="Select prerequisite subject"
                className="flex-1 px-3 py-2 rounded-lg border border-[var(--border-light)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
              >
                <option value="">-- Select Prerequisite --</option>
                {subjects
                  .filter((s) => s.subject_id !== prereqSubject.subject_id)
                  .map((s) => (
                    <option key={s.subject_id} value={s.subject_id}>
                      {s.subject_id} — {s.subject_name}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                disabled={!selectedPrereqId}
                onClick={handleAddPrereq}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold"
              >
                Add
              </button>
            </div>

            {loadingPrereqs ? (
              <p className="text-xs text-[var(--text-muted)]">Loading prerequisites...</p>
            ) : prereqs.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No prerequisites configured for this subject.</p>
            ) : (
              <ul className="divide-y divide-[var(--border-light)]">
                {prereqs.map((p) => (
                  <li key={p.id} className="py-2 flex items-center justify-between text-sm">
                    <span className="text-[var(--text-primary)]">
                      {p.prerequisite_subject_id} — {p.PrerequisiteSubject?.subject_name}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemovePrereq(p.prerequisite_subject_id)}
                      aria-label={`Remove ${p.prerequisite_subject_id}`}
                      className="text-red-500 hover:text-red-700 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </DashboardChildPageTemplate>
  );
};

export default ManageSubjectsAdmin;