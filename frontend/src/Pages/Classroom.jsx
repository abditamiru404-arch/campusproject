import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import DashboardChildPageTemplate from "../ui/Templates/DashboardChildPageTemplate";
import ClassroomCard from "../ui/Cards/ClassroomCard";
import { getUserRole } from "../utils/auth";
import api from "../api/axios.js";
import { PlusCircle, School } from "lucide-react";
import { getApiErrorMessage } from "../utils/apiError.js";

export default function Classroom() {
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const role = getUserRole();
  const navigate = useNavigate();

  const fetchClasses = () => {
    setLoading(true);
    setError("");
    api
      .get("/api/classes/current-year/")
      .then((res) => {
        setClasses(res.data?.data || []);
      })
      .catch((err) => {
        setError(getApiErrorMessage(err, "Failed to load classrooms."));
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchClasses();
  }, []);

  return (
    <DashboardChildPageTemplate
      title="Classrooms"
      desc="View all classes with student count and mentor information."
      width="max-w-7xl"
    >
      {role === "Admin" && (
        <div className="flex justify-end mb-6">
          <button
            type="button"
            onClick={() => navigate("/admin/Dashboard/AddClassAdmin")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition"
          >
            <PlusCircle className="w-4 h-4" /> Add Class
          </button>
        </div>
      )}

      {loading ? (
        <div className="p-10 text-center text-sm text-[var(--text-muted)]">
          Loading classrooms...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="p-5 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm flex items-center justify-between"
        >
          <span>{error}</span>
          <button type="button" onClick={fetchClasses} className="underline text-xs font-medium">
            Retry
          </button>
        </div>
      ) : classes.length === 0 ? (
        <div className="p-12 text-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] flex flex-col items-center gap-3">
          <School className="w-8 h-8 text-[var(--text-muted)] opacity-60" />
          <p className="text-sm font-medium text-[var(--text-primary)]">
            No classrooms found for the current academic year.
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {role === "Admin"
              ? "Click 'Add Class' to create classes and assign mentors."
              : "Classes will appear here once an administrator creates them."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {classes.map((cls) => (
            <ClassroomCard
              key={`${cls.class_id}-${cls.semester}`}
              id={cls.id}
              name={cls.class_id}
              dept={cls.semester}
              students={cls.total_students || 0}
              mentor={cls.mentor_name || "Not Assigned"}
              isAdmin={role === "Admin"}
            />
          ))}
        </div>
      )}
    </DashboardChildPageTemplate>
  );
}
