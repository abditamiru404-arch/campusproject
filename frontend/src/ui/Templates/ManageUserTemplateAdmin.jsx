import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import PageHeader from "../common/PageHeader";
import { SearchField } from "../common/TableControls";

/**
 * List-page shell used by the Admin management screens.
 *
 * Same public API as before (`user`, `desc`, `searchDesc`, `addLink`,
 * `searchTerm`, `setSearchTerm`, `children`) so every existing page keeps
 * working, but the layout now comes from the shared design system:
 *   · consistent page header + breadcrumb-free title block
 *   · a 40px-tall search field that no longer collapses on narrow screens
 *   · the "Add" action is a proper labelled button instead of a submit button
 *     nested inside a <Link> (which confused keyboard users and produced
 *     implicit submits)
 *   · the content card is responsive: horizontal table scroll happens inside
 *     the card, never across the page.
 */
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
