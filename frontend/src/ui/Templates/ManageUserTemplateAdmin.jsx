import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import PageHeader from "../common/PageHeader";
import { SearchField } from "../common/TableControls";

/** Shared list-page shell for administrative management screens. */
const ManageUserTemplateAdmin = ({
  user,
  desc,
  searchDesc,
  children,
  addLink,
  addLabel,
  searchTerm,
  setSearchTerm,
  actions = null,
}) => {
  return (
    <div className="ui-page">
      <PageHeader
        title={`Manage ${user}`}
        description={desc}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {actions}
            {addLink && (
              <Link to={addLink} className="ui-btn ui-btn-primary">
                <Plus size={16} aria-hidden="true" />
                {addLabel || `Add ${user}`}
              </Link>
            )}
          </div>
        }
      />

      <section className="ui-card">
        {typeof setSearchTerm === "function" && (
          <div className="flex flex-col gap-3 border-b border-[var(--border-color)] p-3 sm:flex-row sm:items-center sm:justify-between">
            <SearchField
              id={`search-${String(user).toLowerCase()}`}
              value={searchTerm || ""}
              onChange={setSearchTerm}
              placeholder={searchDesc || `Search ${user}…`}
              label={`Search ${user}`}
              className="w-full sm:max-w-sm"
            />
            <p className="text-xs text-[var(--text-muted)]">
              Searches the records loaded from the server.
            </p>
          </div>
        )}

        <div className="w-full overflow-hidden">{children}</div>
      </section>
    </div>
  );
};

export default ManageUserTemplateAdmin;
