import { useCallback, useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import { EmptyState, ErrorState, LoadingState } from "../../ui/common/States";
import { FilterSelect } from "../../ui/common/TableControls";
import api from "../../api/axios";
import { getApiErrorMessage } from "../../utils/apiError";
import { useToast } from "../../context/ToastContext";

/**
 * Learning materials (student view).
 *
 * Fixes:
 *  • loading, error and empty states (the list used to render nothing at all,
 *    so an empty or failed response was indistinguishable from a broken page)
 *  • the duplicate initial request (mount effect + filter effect both fetched
 *    "all materials") is gone
 *  • download no longer builds a URL from `api.defaults.baseURL`, which is
 *    `undefined` when the app is served behind a relative base URL. It now
 *    requests the file through the axios instance (so the auth cookie is sent)
 *    and opens a blob URL, with an explicit failure toast.
 *  • `console.log` of the raw API payload removed.
 */
export default function ViewLearningMaterial() {
  const { showToast } = useToast();

  const [subjectFilter, setSubjectFilter] = useState("");
  const [subjects, setSubjects] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  const loadMaterials = useCallback(async (subjectId = "") => {
    setLoading(true);
    setError(null);
    try {
      const url = subjectId
        ? `/api/learning-materials?subject_id=${encodeURIComponent(subjectId)}`
        : "/api/learning-materials";
      const res = await api.get(url);
      setMaterials(res.data?.data || []);
    } catch (err) {
      setError(err);
      setMaterials([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Subjects available to this student, then the materials for the filter.
  useEffect(() => {
    let cancelled = false;

    api
      .get("/api/learning-materials/subjects-from-timetable")
      .then((res) => {
        if (!cancelled) setSubjects(res.data?.data || []);
      })
      .catch(() => {
        if (!cancelled) setSubjects([]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    loadMaterials(subjectFilter);
  }, [subjectFilter, loadMaterials]);

  const handleDownload = async (material) => {
    setDownloadingId(material.id);
    try {
      const response = await api.get(`/api/learning-materials/${material.id}/download`, {
        responseType: "blob",
      });

      const fileName = `${material.title || "material"}.${material.file_type || "bin"}`;
      const blobUrl = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      showToast(getApiErrorMessage(err, "The file could not be downloaded."), "error");
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <DashboardChildPageTemplate
      title="Learning materials"
      desc="Notes, slides and reading shared by your instructors for your registered subjects."
      width="max-w-6xl"
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <label htmlFor="material-subject" className="ui-label">
              Filter by subject
            </label>
            <FilterSelect
              id="material-subject"
              label="Filter by subject"
              value={subjectFilter}
              onChange={setSubjectFilter}
              options={subjects.map((subject) => ({
                value: subject.subject_id,
                label: subject.subject_name,
              }))}
              placeholder="All subjects"
            />
          </div>
          <p className="text-xs text-[var(--text-muted)]" aria-live="polite">
            {loading ? "Loading…" : `${materials.length} material${materials.length === 1 ? "" : "s"}`}
          </p>
        </div>

        {loading ? (
          <div className="ui-card">
            <LoadingState label="Loading learning materials…" variant="skeleton" rows={4} />
          </div>
        ) : error ? (
          <div className="ui-card">
            <ErrorState
              message={getApiErrorMessage(error, "Learning materials could not be loaded.")}
              onRetry={() => loadMaterials(subjectFilter)}
              variant={error?.response?.status === 403 ? "unauthorized" : "error"}
            />
          </div>
        ) : materials.length === 0 ? (
          <div className="ui-card">
            <EmptyState
              title={subjectFilter ? "No materials for this subject" : "No materials available"}
              description={
                subjectFilter
                  ? "Your instructor has not uploaded material for this subject yet. Try another subject or clear the filter."
                  : "Materials appear here once an instructor uploads notes, slides or readings for one of your registered subjects."
              }
              action={
                subjectFilter ? (
                  <button
                    type="button"
                    className="ui-btn ui-btn-secondary ui-btn-sm"
                    onClick={() => setSubjectFilter("")}
                  >
                    Clear filter
                  </button>
                ) : null
              }
            />
          </div>
        ) : (
          <ul className="space-y-3">
            {materials.map((material) => (
              <li
                key={material.id}
                className="ui-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--brand-600)]"
                  >
                    <FileText size={18} />
                  </span>

                  <div className="min-w-0">
                    <h3 className="ui-wrap-anywhere text-sm font-semibold text-[var(--text-primary)]">
                      {material.title}
                    </h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)]">
                      {material.Subject?.subject_name && (
                        <span className="ui-badge ui-badge-neutral">
                          {material.Subject.subject_name}
                        </span>
                      )}
                      {material.Faculty?.name && <span>By {material.Faculty.name}</span>}
                      {material.createdAt && (
                        <span>{new Date(material.createdAt).toLocaleDateString()}</span>
                      )}
                      <span>
                        {(material.file_type || "file").toUpperCase()}
                        {material.file_size ? ` · ${material.file_size} KB` : ""}
                      </span>
                    </p>
                    {material.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--text-muted)]">
                        {material.description}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDownload(material)}
                  disabled={downloadingId === material.id}
                  className="ui-btn ui-btn-secondary shrink-0"
                  aria-label={`Download ${material.title}`}
                >
                  <Download size={15} aria-hidden="true" />
                  {downloadingId === material.id ? "Preparing…" : "Download"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DashboardChildPageTemplate>
  );
}
