import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../../api/axios.js";
import ManageUserTemplateAdmin from "../../ui/Templates/ManageUserTemplateAdmin";
import DataTable from "../../ui/common/DataTable";
import { Pagination } from "../../ui/common/TableControls";
import { StatusBadge } from "../../ui/common/StatusBadge";
import ActivateDeactivateButton from "../../ui/Buttons/ActivateDeactivateButton.jsx";
import DeleteButton from "../../ui/Buttons/DeleteButton.jsx";
import EditButton from "../../ui/Buttons/EditButton.jsx";
import useAsyncData from "../../hooks/useAsyncData";
import useClientTable from "../../hooks/useClientTable";
import { getApiErrorMessage } from "../../utils/apiError";
import { useConfirm } from "../../context/ConfirmContext";
import { useToast } from "../../context/ToastContext";

/**
 * Manage faculty.
 *
 * Two different destructive operations used to be labelled identically with
 * `window.confirm`: "deactivate" (PUT active-inactive) and "delete"
 * (DELETE, which permanently removes the faculty row *and* the login account).
 * They are now clearly distinguished, both routed through the shared
 * ConfirmDialog with explicit consequences in the message.
 */
const ManageFacultyAdmin = () => {
  const navigate = useNavigate();
  const { showConfirm } = useConfirm();
  const { showToast } = useToast();

  const [actionKey, setActionKey] = useState(null);

  const { data, loading, error, reload } = useAsyncData(async () => {
    const res = await api.get("/api/faculties/");
    return res.data?.data || res.data || [];
  }, []);

  const faculties = Array.isArray(data) ? data : [];

  const table = useClientTable(faculties, {
    searchFields: ["faculty_id", "name", "email", "phone"],
    pageSize: 10,
    initialSort: { key: "name", direction: "asc" },
    sorters: {
      name: (row) => row.name,
      faculty_id: (row) => row.faculty_id,
      status: (row) => row.User?.status,
    },
  });

  const toggleStatus = (faculty) => {
    const isActive = faculty.User?.status === "active";
    const nextStatus = isActive ? "inactive" : "active";

    showConfirm({
      title: `${isActive ? "Deactivate" : "Activate"} faculty`,
      message: isActive
        ? `Block sign-in for ${faculty.name}? Their teaching history and records are preserved.`
        : `Restore sign-in for ${faculty.name}?`,
      confirmLabel: isActive ? "Deactivate" : "Activate",
      tone: isActive ? "danger" : "primary",
      onConfirm: async () => {
        setActionKey(faculty.faculty_id);
        try {
          await api.put(`/api/faculties/active-inactive/${faculty.user_id}`, {});
          showToast(`${faculty.name} is now ${nextStatus}.`, "success");
          reload();
        } catch (err) {
          showToast(getApiErrorMessage(err, "Could not change the faculty status."), "error");
        } finally {
          setActionKey(null);
        }
      },
    });
  };

  const removeFaculty = (faculty) => {
    showConfirm({
      title: "Delete faculty record",
      message: `This permanently removes ${faculty.name} (${faculty.faculty_id}) and their login account. This cannot be undone. Consider deactivating instead if you only need to suspend access.`,
      confirmLabel: "Delete permanently",
      tone: "danger",
      onConfirm: async () => {
        setActionKey(faculty.faculty_id);
        try {
          await api.delete(`/api/faculties/${faculty.faculty_id}`);
          showToast(`${faculty.name} was deleted.`, "success");
          reload();
        } catch (err) {
          showToast(getApiErrorMessage(err, "Could not delete this faculty record."), "error");
        } finally {
          setActionKey(null);
        }
      },
    });
  };

  const columns = [
    {
      key: "name",
      header: "Name",
      sortable: true,
      className: "font-medium text-[var(--text-primary)]",
    },
    { key: "faculty_id", header: "Faculty ID", sortable: true, className: "whitespace-nowrap" },
    { key: "email", header: "Email", className: "ui-wrap-anywhere text-xs" },
    { key: "phone", header: "Phone", className: "whitespace-nowrap text-xs" },
    {
      key: "status",
      header: "Account",
      sortable: true,
      render: (faculty) => <StatusBadge status={faculty.User?.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      className: "whitespace-nowrap",
      render: (faculty) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <EditButton
            onClick={() => navigate(`/admin/Dashboard/EditFacultyAdmin/${faculty.faculty_id}`)}
            disabled={actionKey === faculty.faculty_id}
          />
          <ActivateDeactivateButton
            status={faculty.User?.status}
            disabled={actionKey === faculty.faculty_id}
            onClick={() => toggleStatus(faculty)}
          />
          <DeleteButton
            disabled={actionKey === faculty.faculty_id}
            onClick={() => removeFaculty(faculty)}
          />
        </div>
      ),
    },
  ];

  return (
    <ManageUserTemplateAdmin
      user="Faculty"
      desc="View, search and manage faculty accounts and teaching access."
      searchDesc="Search by faculty ID, name, email or phone…"
      addLink="/admin/dashboard/AddFacultyAdmin"
      addLabel="Add faculty"
      searchTerm={table.query}
      setSearchTerm={table.setQuery}
    >
      <DataTable
        columns={columns}
        rows={table.pageItems}
        rowKey={(faculty) => faculty.faculty_id || faculty.id}
        caption="Faculty members"
        loading={loading}
        error={error ? getApiErrorMessage(error, "Could not load faculty members.") : null}
        onRetry={reload}
        emptyTitle={table.query ? "No matching faculty" : "No faculty yet"}
        emptyDescription={
          table.query
            ? "No faculty member matches this search. Try a different name, ID or email."
            : "Faculty accounts for your course will appear here once created."
        }
        emptyAction={
          <Link to="/admin/dashboard/AddFacultyAdmin" className="ui-btn ui-btn-primary ui-btn-sm">
            Add faculty
          </Link>
        }
        sort={table.sort}
        onSortChange={table.setSort}
        renderMobileCard={(faculty) => (
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-medium text-[var(--text-primary)]">{faculty.name}</p>
                <p className="text-xs text-[var(--text-muted)]">{faculty.faculty_id}</p>
              </div>
              <StatusBadge status={faculty.User?.status} />
            </div>
            <dl className="grid grid-cols-2 gap-1 text-xs">
              <dt className="text-[var(--text-muted)]">Email</dt>
              <dd className="ui-wrap-anywhere">{faculty.email || "—"}</dd>
              <dt className="text-[var(--text-muted)]">Phone</dt>
              <dd>{faculty.phone || "—"}</dd>
            </dl>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <EditButton
                onClick={() => navigate(`/admin/Dashboard/EditFacultyAdmin/${faculty.faculty_id}`)}
                disabled={actionKey === faculty.faculty_id}
              />
              <ActivateDeactivateButton
                status={faculty.User?.status}
                disabled={actionKey === faculty.faculty_id}
                onClick={() => toggleStatus(faculty)}
              />
              <DeleteButton
                disabled={actionKey === faculty.faculty_id}
                onClick={() => removeFaculty(faculty)}
              />
            </div>
          </div>
        )}
      />

      <div className="mt-3">
        <Pagination
          page={table.page}
          pageCount={table.pageCount}
          total={table.filteredCount}
          pageSize={table.pageSize}
          onPageChange={table.setPage}
          label="faculty members"
        />
      </div>
    </ManageUserTemplateAdmin>
  );
};

export default ManageFacultyAdmin;
