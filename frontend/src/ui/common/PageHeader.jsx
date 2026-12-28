import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import NavigateBackButton from "../Buttons/NavigateBackButton";

/**
 * PageHeader — consistent title block for every panel.
 *
 * Usage:
 *   <PageHeader
 *     title="Manage Students"
 *     description="View, edit and manage student records"
 *     breadcrumbs={[{ label: "Admin", to: "/admin/Dashboard" }, { label: "Students" }]}
 *     actions={<Link className="ui-btn ui-btn-primary" to="...">Add student</Link>}
 *   />
 */
const PageHeader = ({
  title,
  description,
  breadcrumbs = [],
  actions = null,
  showBackButton = true,
  children,
}) => {
  return (
    <header className="ui-page-header">
      <div className="min-w-0">
        {breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-2">
            <ol className="flex flex-wrap items-center gap-1 text-xs text-[var(--text-muted)]">
              {breadcrumbs.map((crumb, index) => {
                const isLast = index === breadcrumbs.length - 1;
                return (
                  <li key={`${crumb.label}-${index}`} className="flex items-center gap-1">
                    {crumb.to && !isLast ? (
                      <Link to={crumb.to} className="hover:underline hover:text-[var(--brand-600)]">
                        {crumb.label}
                      </Link>
                    ) : (
                      <span aria-current={isLast ? "page" : undefined}>{crumb.label}</span>
                    )}
                    {!isLast && <ChevronRight size={12} aria-hidden="true" />}
                  </li>
                );
              })}
            </ol>
          </nav>
        )}

        <div className="flex items-start gap-3">
          {showBackButton && <NavigateBackButton />}
          <div className="min-w-0">
            <h1 className="ui-page-title">{title}</h1>
            {description && <p className="ui-page-subtitle">{description}</p>}
            {children}
          </div>
        </div>
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0 md:justify-end">{actions}</div>
      )}
    </header>
  );
};

export default PageHeader;
