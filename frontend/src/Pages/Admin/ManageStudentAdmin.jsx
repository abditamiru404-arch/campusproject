import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../../api/axios.js";
import ManageUserTemplateAdmin from "../../ui/Templates/ManageUserTemplateAdmin";
import DataTable from "../../ui/common/DataTable";
import { FilterSelect, Pagination } from "../../ui/common/TableControls";
import { StatusBadge } from "../../ui/common/StatusBadge";
import ActivateDeactivateButton from "../../ui/Buttons/ActivateDeactivateButton.jsx";
import EditButton from "../../ui/Buttons/EditButton.jsx";
import useAsyncData from "../../hooks/useAsyncData";
import useClientTable from "../../hooks/useClientTable";
import { getApiErrorMessage } from "../../utils/apiError";
import { useConfirm } from "../../context/ConfirmContext";
import { useToast } from "../../context/ToastContext";

/**
 * Manage students.
 *
 * Improvements over the previous version:
 *  • loading / error / empty states are distinct (a failed request used to show
 *    "No results found for """ as if the university had no students)
 *  • errors are surfaced to the user, not only `console.error`'d
 *  • pagination + column sorting for the full student list (the table used to
 *    render every record at once)
 *  • `window.confirm` and its unlabelled duplicate "Delete" action replaced by
 *    the shared ConfirmDialog — the "Delete" button called the same
 *    account-status endpoint as the toggle, so it is now a single, honestly
 *    labelled action
 *  • responsive: the table becomes record cards below `md`
 *  • `student.User?.status` is explained with a text badge, not colour alone
 */
const ManageStudentAdmin = () => {
  const navigate = useNavigate();
  const { showConfirm } = useConfirm();
  const { showToast } = useToast();

  const [actionId, setActionId] = useState(null);
  const [yearFilter, setYearFilter] = useState("");

  const { data, loading, error, reload } = useAsyncData(async () => {
    const res = await api.get("/api/students/");
    return res.data?.data || res.data || [];
  }, []);

  const students = Array.isArray(data) ? data : [];

  const yearOptions = useMemo(() => {
    const unique = [...new Set(students.map((student) => student.year_of_study).filter(Boolean))];
    return unique.sort().map((year) => ({ value: year, label: year }));
  }, [students]);

  const visible = useMemo(
    () =>
      yearFilter
        ? students.filter((student) => student.year_of_study === yearFilter)
        : students,
    [students, yearFilter],
  );

  const table = useClientTable(visible, {
    searchFields: ["student_id", "name", "email", "year_of_study", "academic_status"],
    pageSize: 10,
    initialSort: { key: "student_id", direction: "asc" },
    sorters: {
      student_id: (row) => row.student_id,
      name: (row) => row.name,
      year_of_study: (row) => row.year_of_study,
      status: (row) => row.User?.status,
    },
  });

  const changeStatus = (student) => {
    const currentStatus = student.User?.status === "active" ? "active" : "inactive";
    const nextStatus = currentStatus === "active" ? "inactive" : "active";

    showConfirm({
      title: `${nextStatus === "active" ? "Activate" : "Deactivate"} student`,
      message:
        nextStatus === "active"
          ? `Restore sign-in and academic access for ${student.name} (${student.student_id})?`
          : `Block sign-in for ${student.name} (${student.student_id})? Academic records are preserved and the account can be reactivated later.`,
      confirmLabel: nextStatus === "active" ? "Activate" : "Deactivate",
      tone: nextStatus === "active" ? "primary" : "danger",
      onConfirm: async () => {
        setActionId(student.student_id);
        try {
          await api.patch(`/api/registrars/students/${student.student_id}/account-status`, {
            status: nextStatus,
          });
          showToast(
            `${student.name} is now ${nextStatus === "active" ? "active" : "inactive"}.`,
            "success",
          );
          reload();
        } catch (err) {
          showToast(getApiErrorMessage(err, "Could not update the account status."), "error");
        } finally {
          setActionId(null);
        }
      },
    });
  };

  const columns = [
    {
      key: "student_id",
      header: "Enrollment No",
      sortable: true,
      className: "font-medium text-[var(--text-primary)] whitespace-nowrap",
    },
    {
      key: "name",
      header: "Name",
      sortable: true,
      className: "font-medium text-[var(--text-primary)]",
    },
    { key: "year_of_study", header: "Year", sortable: true },
    {
      key: "email",
      header: "Email",
      className: "ui-wrap-anywhere text-xs",
    },
    {
      key: "status",
      header: "Account",
      sortable: true,
      render: (student) => <StatusBadge status={student.User?.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      className: "whitespace-nowrap",
      render: (student) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <EditButton
            onClick={() => navigate(`/admin/Dashboard/EditStudentAdmin/${student.student_id}`)}
            disabled={actionId === student.student_id}
          />
          <ActivateDeactivateButton
            status={student.User?.status}
            disabled={actionId === student.student_id}
            onClick={() => changeStatus(student)}
          />
        </div>
      ),
    },
  ];

  return (
    <ManageUserTemplateAdmin
      user="Students"
      desc="View, search and manage student accounts within your assigned course."
      searchDesc="Search by enrollment no, name, email or year…"
      addLink="/admin/dashboard/AddStudentAdmin"
      addLabel="Add student"
      searchTerm={table.query}
      setSearchTerm={table.setQuery}
      actions={
        yearOptions.length > 0 ? (
          <FilterSelect
            id="student-year-filter"
            label="Filter by year of study"
            value={yearFilter}
            onChange={(value) => {
              setYearFilter(value);
              table.setPage(1);
            }}
            options={yearOptions}
            placeholder="All years"
            className="w-full sm:w-40"
          />
        ) : null
      }
    >
      <DataTable
        columns={columns}
        rows={table.pageItems}
        rowKey={(student) => student.student_id}
        caption="Students"
        loading={loading}
        error={error ? getApiErrorMessage(error, "Could not load students.") : null}
        onRetry={reload}
        emptyTitle={table.query || yearFilter ? "No matching students" : "No students yet"}
        emptyDescription={
          table.query || yearFilter
            ? "No student matches the current search and filters. Clear them to see all records."
            : "Students created for your course will appear here. You can also add the first one."
        }
        emptyAction={
          <Link to="/admin/dashboard/AddStudentAdmin" className="ui-btn ui-btn-primary ui-btn-sm">
            Add student
          </Link>
        }
        sort={table.sort}
        onSortChange={table.setSort}
        renderMobileCard={(student) => (
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-medium text-[var(--text-primary)]">{student.name}</p>
                <p className="text-xs text-[var(--text-muted)]">{student.student_id}</p>
              </div>
              <StatusBadge status={student.User?.status} />
            </div>
            <dl className="grid grid-cols-2 gap-1 text-xs">
              <dt className="text-[var(--text-muted)]">Year</dt>
              <dd>{student.year_of_study || "—"}</dd>
              <dt className="text-[var(--text-muted)]">Email</dt>
              <dd className="ui-wrap-anywhere">{student.email || "—"}</dd>
            </dl>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <EditButton
                onClick={() => navigate(`/admin/Dashboard/EditStudentAdmin/${student.student_id}`)}
                disabled={actionId === student.student_id}
              />
              <ActivateDeactivateButton
                status={student.User?.status}
                disabled={actionId === student.student_id}
                onClick={() => changeStatus(student)}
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
          label="students"
        />
      </div>
    </ManageUserTemplateAdmin>
  );
};

export default ManageStudentAdmin;
